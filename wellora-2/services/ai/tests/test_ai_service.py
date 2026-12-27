from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

SAMPLE_CONTEXT = {
    "userId": "00000000-0000-4000-8000-000000000001",
    "name": "Aarav",
    "fitnessGoals": ["STRENGTH", "FAT_LOSS"],
    "experienceLevel": "BEGINNER",
    "workoutFrequencyPerWeek": 3,
    "workoutDurationMinutes": 45,
    "availableEquipment": ["BODYWEIGHT", "DUMBBELLS"],
    "workoutLocation": "HOME",
    "dietaryPreferences": ["INDIAN_HOME_STYLE", "VEGETARIAN"],
    "exerciseLimitations": ["Knee discomfort"],
    "dailyCalorieTarget": 2100,
    "dailyProteinTargetG": 130,
    "dailyWaterTargetMl": 2600,
    "recentSessionsCount7d": 2,
    "recentMinutes7d": 80,
    "todayCalories": 950,
    "todayProteinG": 45.0,
    "todayWaterMl": 1200,
}

SAMPLE_EXERCISES = [
    {
        "id": "11111111-1111-4111-8111-111111111111",
        "slug": "push-up",
        "name": "Standard Push-Up",
        "category": "STRENGTH",
        "primaryMuscle": "Chest",
        "equipment": "BODYWEIGHT",
        "difficulty": "BEGINNER",
        "instructions": ["Lower chest to floor", "Press back up"],
        "cues": ["Squeeze glutes"],
    },
    {
        "id": "22222222-2222-4222-8222-222222222222",
        "slug": "glute-bridge",
        "name": "Bodyweight Glute Bridge",
        "category": "STRENGTH",
        "primaryMuscle": "Glutes",
        "equipment": "YOGA_MAT",
        "difficulty": "BEGINNER",
        "instructions": ["Drive through heels"],
        "cues": ["Squeeze glutes"],
    },
    {
        "id": "33333333-3333-4333-8333-333333333333",
        "slug": "one-arm-dumbbell-row",
        "name": "Single-Arm Dumbbell Row",
        "category": "HYPERTROPHY",
        "primaryMuscle": "Back",
        "equipment": "DUMBBELLS",
        "difficulty": "BEGINNER",
        "instructions": ["Pull dumbbell to hip"],
        "cues": ["Keep hips square"],
    },
    {
        "id": "44444444-4444-4444-8444-444444444444",
        "slug": "walking-lunge",
        "name": "Forward / Walking Lunge",
        "category": "STRENGTH",
        "primaryMuscle": "Quads",
        "equipment": "BODYWEIGHT",
        "difficulty": "BEGINNER",
        "instructions": ["Step forward"],
        "cues": ["Tall posture"],
    },
]

SAMPLE_FOODS = [
    {
        "id": "aaaa1111-1111-4111-8111-111111111111",
        "name": "Whole Wheat Roti / Chapati",
        "slug": "whole-wheat-roti-chapati",
        "servingLabel": "1 medium roti (35g)",
        "servingGrams": 35,
        "calories": 104,
        "proteinG": 3.4,
        "carbsG": 20.5,
        "fatG": 1.0,
        "isIndian": True,
    },
    {
        "id": "aaaa2222-2222-4222-8222-222222222222",
        "name": "Toor / Moong Dal (Cooked)",
        "slug": "toor-moong-dal-cooked",
        "servingLabel": "1 katori (150g)",
        "servingGrams": 150,
        "calories": 162,
        "proteinG": 9.2,
        "carbsG": 22.8,
        "fatG": 3.6,
        "isIndian": True,
    },
    {
        "id": "aaaa3333-3333-4333-8333-333333333333",
        "name": "Plain Curd / Dahi",
        "slug": "plain-curd-dahi",
        "servingLabel": "1 katori (150g)",
        "servingGrams": 150,
        "calories": 92,
        "proteinG": 5.2,
        "carbsG": 7.1,
        "fatG": 4.6,
        "isIndian": True,
    },
]


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_coach_endpoint_and_safety():
    res = client.post(
        "/api/ai/v1/coach",
        json={
            "message": "Explain how to do a push-up",
            "history": [],
            "context": SAMPLE_CONTEXT,
            "exercises": SAMPLE_EXERCISES,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "EXERCISE_EXPLANATION"
    assert len(body["reply"]) > 10


def test_workout_generator_respects_knee_limitation():
    res = client.post(
        "/api/ai/v1/workout-plan",
        json={
            "daysPerWeek": 3,
            "context": SAMPLE_CONTEXT,
            "exercises": SAMPLE_EXERCISES,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["days"]) == 3
    all_ex_ids = {
        pe["exerciseId"]
        for day in body["days"]
        for pe in day["plannedExercises"]
    }
    # Walking lunge (4444...) should be excluded due to knee discomfort limitation
    assert "44444444-4444-4444-8444-444444444444" not in all_ex_ids


def test_nutrition_interpret_indian_meal():
    res = client.post(
        "/api/ai/v1/nutrition/interpret",
        json={
            "description": "2 rotis, 1 dal, 1 curd",
            "context": SAMPLE_CONTEXT,
            "foods": SAMPLE_FOODS,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["items"]) == 3
    assert body["totalCalories"] == 462.0


def test_adaptive_recommendations():
    res = client.post(
        "/api/ai/v1/recommendations",
        json={"context": SAMPLE_CONTEXT},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["recommendations"]) >= 2
    assert "2/3 workouts completed" in body["progressSummary"]


def test_coach_general_fallback_gives_distinct_contextual_replies():
    prompts = [
        "i am 21 age can i improve my height",
        "ok",
        "how can i lose belly fat safely",
        "how do i sleep better and recover from soreness",
    ]
    replies: list[str] = []
    history = []
    for prompt in prompts:
        res = client.post(
            "/api/ai/v1/coach",
            json={
                "message": prompt,
                "history": history,
                "context": SAMPLE_CONTEXT,
                "exercises": SAMPLE_EXERCISES,
            },
        )
        assert res.status_code == 200
        reply = res.json()["reply"]
        replies.append(reply)
        history.append({"role": "USER", "content": prompt})
        history.append({"role": "ASSISTANT", "content": reply})

    assert len(set(replies)) == len(prompts)
    assert "growth plates" in replies[0].lower()
    assert "got it" in replies[1].lower()
    assert "calorie deficit" in replies[2].lower()
    assert "sleep" in replies[3].lower()
