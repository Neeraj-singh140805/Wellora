from __future__ import annotations

import json
import time
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import settings


@dataclass
class LlmResult:
    data: dict[str, Any] | None
    provider_used: str
    used_fallback: bool
    tokens_used: int
    latency_ms: int


async def generate_structured_json(
    system_prompt: str,
    user_prompt: str,
) -> LlmResult:
    """
    Calls configured OpenAI-compatible or Gemini endpoint with JSON output mode.
    Returns used_fallback=True cleanly when no API key is configured or provider fails.
    """
    started = time.perf_counter()
    api_key = settings.llm_api_key.strip()
    if not api_key or api_key.startswith("replace-with"):
        return LlmResult(
            data=None,
            provider_used="deterministic-fallback",
            used_fallback=True,
            tokens_used=0,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )

    try:
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            if settings.llm_provider.lower() == "gemini":
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{settings.llm_model}:generateContent?key={api_key}"
                )
                payload = {
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {"text": f"{system_prompt}\n\nRespond ONLY with valid JSON.\n\n{user_prompt}"}
                            ],
                        }
                    ],
                    "generationConfig": {"responseMimeType": "application/json"},
                }
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                body = resp.json()
                text = body["candidates"][0]["content"]["parts"][0]["text"]
                usage = body.get("usageMetadata", {})
                tokens = int(usage.get("totalTokenCount", 0))
                return LlmResult(
                    data=json.loads(text),
                    provider_used=f"gemini:{settings.llm_model}",
                    used_fallback=False,
                    tokens_used=tokens,
                    latency_ms=int((time.perf_counter() - started) * 1000),
                )

            # OpenAI / OpenAI-compatible endpoint
            url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
            headers = {
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            }
            payload = {
                "model": settings.llm_model,
                "response_format": {"type": "json_object"},
                "temperature": 0.2,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            }
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            body = resp.json()
            text = body["choices"][0]["message"]["content"]
            tokens = int(body.get("usage", {}).get("total_tokens", 0))
            return LlmResult(
                data=json.loads(text),
                provider_used=f"{settings.llm_provider}:{settings.llm_model}",
                used_fallback=False,
                tokens_used=tokens,
                latency_ms=int((time.perf_counter() - started) * 1000),
            )
    except Exception:
        return LlmResult(
            data=None,
            provider_used="deterministic-fallback",
            used_fallback=True,
            tokens_used=0,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
