"""Assistant service: deterministic grounded rules, optional generative model.

The default engine is a rule-based responder over the client-supplied session
context. It is explicitly NOT a generative model. When ``ATLAS_LLM_API_KEY`` and
``ATLAS_LLM_MODEL`` are set, an OpenAI-compatible chat completion may be used; the
response then reports ``isGenerative=True`` and the provider engine label. Any
failure falls back to the rule engine and is labelled as a fallback.
"""

from __future__ import annotations

import re
from typing import Any

import httpx

from ..config import DISCLAIMER, LLM_API_KEY, LLM_BASE_URL, LLM_MODEL, LLM_TIMEOUT_SECONDS

ASSISTANT_DISCLAIMER = (
    "ATLAS assistant answers are generated for a demonstration interface and may be incomplete or "
    "wrong. They are not official warnings or emergency advice. Follow IMD, NDMA, CWC and district "
    "authorities; call 112 in immediate danger."
)

SAFETY = {
    "en": [
        "Call 112 or your local emergency number if there is immediate danger to life.",
        "Follow official evacuation orders from district authorities.",
        "Do not walk or drive through moving floodwater.",
    ],
    "hi": [
        "जान का तत्काल खतरा हो तो 112 या स्थानीय आपातकालीन नंबर पर कॉल करें।",
        "जिला प्रशासन के आधिकारिक निकासी आदेशों का पालन करें।",
        "बहते बाढ़ के पानी में पैदल या वाहन से न उतरें।",
    ],
}


def _fmt(value: Any, unit: str = "") -> str:
    if value is None:
        return "unavailable"
    return f"{value}{(' ' + unit) if unit else ''}"


def _top_risks(context: dict[str, Any]) -> list[dict[str, Any]]:
    risks = context.get("risks") or []
    return sorted(risks, key=lambda r: r.get("index") or 0, reverse=True)


def _level_label(risk: dict[str, Any]) -> str:
    """Accept either ``level`` as a string or as ``{"label": ...}``."""
    level = risk.get("level")
    if isinstance(level, dict):
        return level.get("label") or "—"
    if isinstance(level, str) and level:
        return level
    return risk.get("levelLabel") or "—"


def _risk_line(risk: dict[str, Any], language: str) -> str:
    label = risk.get("hazardLabel") or risk.get("hazard") or "Hazard"
    index = risk.get("index")
    level = _level_label(risk)
    coverage = risk.get("coveragePct")
    if language == "hi":
        return f"{label}: सूचकांक {index}/100 ({level}), इनपुट कवरेज {coverage}%।"
    return f"{label}: index {index}/100 ({level}), input coverage {coverage}%."


def _context_header(context: dict[str, Any], language: str) -> str:
    location = context.get("location") or {}
    weather = context.get("weather") or {}
    current = weather.get("current") or {}
    name = location.get("name") or "the selected location"
    state = location.get("state")
    place = f"{name}, {state}" if state else name
    if language == "hi":
        if not current:
            return f"{place} के लिए मौसम डेटा उपलब्ध नहीं है।"
        return (
            f"{place} में अभी {_fmt(current.get('tempC'), '°C')} तापमान, "
            f"{_fmt(current.get('condition'))}, हवा {_fmt(current.get('windKph'), 'किमी/घंटा')} और "
            f"आर्द्रता {_fmt(current.get('humidityPct'), '%')} है।"
        )
    if not current:
        return f"Weather data is not available for {place}."
    return (
        f"At {place} the current values are {_fmt(current.get('tempC'), '°C')}, "
        f"{_fmt(current.get('condition'))}, wind {_fmt(current.get('windKph'), 'km/h')} "
        f"and humidity {_fmt(current.get('humidityPct'), '%')}."
    )


def _rule_reply(message: str, language: str, context: dict[str, Any]) -> dict[str, Any]:
    text = (message or "").lower()
    hi = language == "hi"
    weather = context.get("weather") or {}
    current = weather.get("current") or {}
    risks = _top_risks(context)
    alerts = context.get("alerts") or []
    data_mode = context.get("dataMode") or weather.get("dataMode") or "demo"
    location = context.get("location") or {}
    place = location.get("name") or "the selected location"

    def has(*words: str) -> bool:
        return any(w in text for w in words)

    parts: list[str] = []
    suggestions: list[str] = []

    if has("earthquake", "भूकंप"):
        parts.append(
            "Earthquakes are deliberately excluded from the ATLAS weather-driven risk index. "
            "They cannot be predicted from temperature, rainfall, wind or pressure. Seismic hazard "
            "requires geological and seismological assessment from the National Center for Seismology."
            if not hi
            else "भूकंप को ATLAS के मौसम-आधारित जोखिम सूचकांक से जानबूझकर बाहर रखा गया है। तापमान, बारिश, हवा या दबाव से भूकंप का पूर्वानुमान नहीं लगाया जा सकता।"
        )
        suggestions = ["What does the flood index use?" if not hi else "बाढ़ सूचकांक क्या उपयोग करता है?"]
    elif has("sos", "offline", "ऑफ़लाइन", "आपातकाल"):
        parts.append(
            "The SOS module saves each request to IndexedDB first, with its original timestamp. "
            "When there is no connection it stays PENDING — OFFLINE and is retried. A record is shown "
            "as SENT only after the backend confirms receipt, and ACKNOWLEDGED only after a responder "
            "record acknowledges it. Nothing is delivered to emergency services by this demonstration."
            if not hi
            else "SOS मॉड्यूल हर अनुरोध को पहले IndexedDB में मूल समय-चिह्न के साथ सहेजता है। कनेक्शन न होने पर वह PENDING — OFFLINE रहता है और फिर प्रयास होता है। बैकएंड पुष्टि के बाद ही SENT दिखाया जाता है; इस डेमो में किसी आपातकालीन सेवा को कुछ नहीं भेजा जाता।"
        )
        suggestions = ["How do I call 112?" if not hi else "मैं 112 पर कैसे कॉल करूँ?"]
    elif has("flood", "rain", "बाढ़", "बारिश"):
        flood = next((r for r in risks if r.get("hazard") == "flood"), None)
        rain24 = None
        hourly = weather.get("hourly") or []
        if hourly:
            rain24 = round(sum(float(h.get("rainfallMm") or 0) for h in hourly[:24]), 1)
        if hi:
            parts.append(_context_header(context, language))
            if flood:
                parts.append(_risk_line(flood, language))
            parts.append(f"अगले 24 घंटे में अनुमानित वर्षा लगभग {_fmt(rain24, 'मिमी')} है। रिवर-गेज और जलग्रहण डेटा जुड़ा नहीं है, इसलिए बाढ़ का विस्तार या समय सत्यापित नहीं किया जा सकता।")
        else:
            parts.append(_context_header(context, language))
            if flood:
                parts.append(_risk_line(flood, language))
                drivers = flood.get("drivers") or []
                drivers = [d for d in drivers if isinstance(d, dict)]
                if drivers:
                    parts.append("Largest available contributors: " + "; ".join(
                        f"{d.get('label')} ({d.get('display')}, score {d.get('score')}/100)" for d in drivers
                    ) + ".")
            parts.append(
                f"Forecast rainfall over the next 24 hours is about {_fmt(rain24, 'mm')}. "
                "River-gauge and catchment hydrology are not connected, so flood extent and timing cannot be confirmed."
            )
        suggestions = ["Compare this with historical floods" if not hi else "इसकी ऐतिहासिक बाढ़ से तुलना करें", "Show the flood factors" if not hi else "बाढ़ के कारक दिखाएं"]
    elif has("cyclone", "wind", "चक्रवात", "हवा"):
        cyclone = next((r for r in risks if r.get("hazard") == "cyclone"), None)
        if hi:
            parts.append(_context_header(context, language))
            if cyclone:
                parts.append(_risk_line(cyclone, language))
            parts.append(f"हवा की गति {_fmt(current.get('windKph'), 'किमी/घंटा')} और झोंके {_fmt(current.get('gustKph'), 'किमी/घंटा')} हैं। कोई आधिकारिक तूफान-ट्रैक या चक्रवात चेतावनी फ़ीड जुड़ी नहीं है; यह चक्रवात पूर्वानुमान नहीं है।")
        else:
            parts.append(_context_header(context, language))
            if cyclone:
                parts.append(_risk_line(cyclone, language))
            parts.append(
                f"Wind is {_fmt(current.get('windKph'), 'km/h')} with gusts to {_fmt(current.get('gustKph'), 'km/h')}, "
                f"and pressure is {_fmt(current.get('pressureHpa'), 'hPa')}. No official storm-track or cyclone "
                "advisory feed is connected, so this is not a cyclone forecast."
            )
        suggestions = ["What should I do before a cyclone?" if not hi else "चक्रवात से पहले क्या करें?"]
    elif has("heat", "temperature", "गर्मी", "तापमान"):
        heat = next((r for r in risks if r.get("hazard") == "heatwave"), None)
        if hi:
            parts.append(_context_header(context, language))
            if heat:
                parts.append(_risk_line(heat, language))
            parts.append("यह आधिकारिक हीटवेव घोषणा नहीं है और IMD के जिला-स्तरीय मानदंड लागू नहीं करता।")
        else:
            parts.append(_context_header(context, language))
            if heat:
                parts.append(_risk_line(heat, language))
            parts.append(
                "This is not an official heatwave declaration and does not apply IMD's district criteria. "
                "Heat risk also depends on duration, night-time relief and vulnerability, which are only partly represented."
            )
        suggestions = ["What precautions help in a heatwave?" if not hi else "गर्मी में क्या सावधानियाँ रखें?"]
    elif has("risk", "index", "score", "जोखिम", "सूचकांक"):
        if hi:
            parts.append(f"{place} के लिए शीर्ष जोखिम सूचकांक:")
            parts.extend(_risk_line(r, language) for r in risks[:4])
            parts.append("ये 0–100 के असंशोधित सूचकांक हैं, संभावनाएँ नहीं।")
        else:
            parts.append(f"Top hazard indices for {place}:")
            parts.extend(_risk_line(r, language) for r in risks[:4])
            parts.append(
                "These are uncalibrated 0–100 composite indices, not probabilities. Missing inputs reduce coverage "
                "and are shown explicitly rather than filled in."
            )
        suggestions = ["Which inputs are missing?" if not hi else "कौन से इनपुट गायब हैं?", "Explain the flood index" if not hi else "बाढ़ सूचकांक समझाएं"]
    elif has("alert", "warning", "bulletin", "चेतावनी"):
        if hi:
            if alerts:
                parts.append(f"इस सत्र में {len(alerts)} नमूना बुलेटिन हैं। ये आधिकारिक IMD/NDMA चेतावनी नहीं हैं।")
                for a in alerts[:3]:
                    parts.append(f"• {a.get('title')} — {a.get('region')} ({a.get('severity')})")
            else:
                parts.append("इस सत्र में कोई बुलेटिन उपलब्ध नहीं है।")
        else:
            if alerts:
                parts.append(f"This session has {len(alerts)} sample bulletins. They are not official IMD/NDMA warnings.")
                for a in alerts[:3]:
                    parts.append(f"• {a.get('title')} — {a.get('region')} ({a.get('severity')})")
            else:
                parts.append("No bulletins are loaded in this session.")
        suggestions = ["Where do official warnings come from?" if not hi else "आधिकारिक चेतावनियाँ कहाँ से आती हैं?"]
    elif has("history", "historical", "compare", "इतिहास", "ऐतिहासिक"):
        parts.append(
            f"Historical context for {place} is available in the Historical Events module: a curated sample "
            "of documented Indian disasters with dates, reported impacts and source attribution. Figures can "
            "differ between agencies and may be revised. Replay weather is reconstructed, not observed."
            if not hi
            else f"{place} के लिए ऐतिहासिक संदर्भ 'Historical Events' मॉड्यूल में उपलब्ध है। यह दस्तावेज़ी भारतीय आपदाओं का चयनित नमूना है; आँकड़े एजेंसियों के बीच भिन्न हो सकते हैं।"
        )
        suggestions = ["How is the replay labelled?" if not hi else "रीप्ले कैसे लेबल किया गया है?"]
    elif has("volunteer", "request", "स्वयंसेवक", "अनुरोध"):
        parts.append(
            "The volunteer network is a demonstration workflow. Requests are stored with their original "
            "timestamp, and accepting or updating one changes local status only. No volunteer, agency or "
            "responder is notified by this build. Public warnings stay separate from individual requests."
            if not hi
            else "स्वयंसेवक नेटवर्क एक प्रदर्शन वर्कफ़्लो है। अनुरोध मूल समय-चिह्न के साथ सहेजे जाते हैं और स्थिति बदलने से केवल स्थानीय रिकॉर्ड बदलता है। इस बिल्ड में किसी स्वयंसेवक या एजेंसी को सूचना नहीं जाती।"
        )
        suggestions = ["How does matching work?" if not hi else "मिलान कैसे काम करता है?"]
    else:
        parts.append(_context_header(context, language))
        if risks:
            parts.append(
                ("सबसे ऊँचा सूचकांक: " if hi else "Highest current index: ") + _risk_line(risks[0], language)
            )
        parts.append(
            f"This is a demonstration assistant grounded on {place}. Ask about the weather values, a hazard index, "
            "historical context, offline SOS behaviour or volunteer workflow. It cannot issue warnings or contact responders."
            if not hi
            else f"यह {place} पर आधारित प्रदर्शन सहायक है। मौसम, जोखिम सूचकांक, ऐतिहासिक संदर्भ, ऑफ़लाइन SOS या स्वयंसेवक वर्कफ़्लो के बारे में पूछें।"
        )
        suggestions = (
            ["Why is flood risk elevated here?", "Explain the risk index", "What does the wind indicate?"]
            if not hi
            else ["यहाँ बाढ़ का जोखिम क्यों बढ़ा है?", "जोखिम सूचकांक समझाएं", "हवा क्या संकेत देती है?"]
        )

    if data_mode != "live":
        parts.append(
            "Data class: the weather values in this session are synthetic demonstration data, not observations or forecasts."
            if not hi
            else "डेटा वर्ग: इस सत्र के मौसम मान संश्लेषित प्रदर्शन डेटा हैं, वास्तविक अवलोकन या पूर्वानुमान नहीं।"
        )

    return {
        "reply": "\n\n".join(p for p in parts if p),
        "engine": "rule-based",
        "engineLabel": "Rule-based assistant (no generative model)" if not hi else "नियम-आधारित सहायक (जनरेटिव मॉडल नहीं)",
        "isGenerative": False,
        "suggestions": suggestions[:4],
        "disclaimer": ASSISTANT_DISCLAIMER,
        "usedFallback": False,
        "language": language,
    }


SYSTEM_PROMPT = (
    "You are the ATLAS AI demonstration assistant. Answer ONLY from the supplied session context. "
    "Never invent observations, warnings, probabilities or official statements. The risk values are "
    "uncalibrated 0-100 indices, not probabilities; say so if relevant. Earthquakes cannot be predicted "
    "from weather. Never claim to have contacted responders or issued a warning. If the context is "
    "insufficient, say what is missing. Keep answers concise (under 180 words) and practical. "
    "Respond in the requested language. End with a one-line reminder to follow official guidance."
)


async def _llm_reply(message: str, language: str, context: dict[str, Any]) -> dict[str, Any] | None:
    if not (LLM_API_KEY and LLM_MODEL):
        return None
    payload = {
        "model": LLM_MODEL,
        "temperature": 0.2,
        "max_tokens": 500,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"Language: {'Hindi' if language == 'hi' else 'English'}\n"
                    f"Question: {message}\n\nSession context (JSON):\n{context}"
                ),
            },
        ],
    }
    headers = {"Authorization": f"Bearer {LLM_API_KEY}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client:
        response = await client.post(f"{LLM_BASE_URL}/chat/completions", json=payload, headers=headers)
        response.raise_for_status()
        data = response.json()
    reply = ((data.get("choices") or [{}])[0].get("message") or {}).get("content")
    if not reply:
        return None
    return {
        "reply": reply.strip(),
        "engine": "generative",
        "engineLabel": f"Generative model ({LLM_MODEL})",
        "isGenerative": True,
        "suggestions": [],
        "disclaimer": ASSISTANT_DISCLAIMER,
        "usedFallback": False,
        "language": language,
    }


async def chat_reply(message: str, language: str = "en", context: dict[str, Any] | None = None) -> dict[str, Any]:
    context = context or {}
    language = "hi" if str(language).lower().startswith("hi") else "en"
    if LLM_API_KEY and LLM_MODEL:
        try:
            result = await _llm_reply(message, language, context)
            if result:
                return result
        except Exception:
            fallback = _rule_reply(message, language, context)
            fallback["usedFallback"] = True
            fallback["engineLabel"] = "Rule-based fallback (generative provider unavailable)"
            fallback["notice"] = "The configured generative provider could not be reached; this answer came from the local rule engine."
            return fallback
    return _rule_reply(message, language, context)


def engine_status() -> dict[str, Any]:
    configured = bool(LLM_API_KEY and LLM_MODEL)
    return {
        "engine": "generative" if configured else "rule-based",
        "engineLabel": f"Generative model ({LLM_MODEL})" if configured else "Rule-based assistant (no generative model)",
        "isGenerative": configured,
        "providerConfigured": configured,
        "disclaimer": ASSISTANT_DISCLAIMER,
    }
