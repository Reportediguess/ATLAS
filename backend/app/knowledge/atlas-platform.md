# How the ATLAS platform works

Source: ATLAS AI demonstration documentation. This describes the application itself, not an official warning service.

## Weather

- The default live provider is Open-Meteo, a model-based weather API. Current conditions are model output, not station observations.
- If the provider is unreachable or disabled, ATLAS shows clearly labelled synthetic demonstration weather.
- The interface reports the data mode, provider and observation time. Never present synthetic values as observations.

## Hazard risk index

- ATLAS computes a transparent rule-based 0–100 composite index for flood, cyclone, thunderstorm, heatwave, landslide and wildfire.
- Each available factor is scored on a fixed ramp, weighted, and renormalised across the available inputs.
- Missing inputs reduce coverage instead of being silently filled in.
- The index is not a probability, has not been calibrated against outcomes, and is not an official warning. Earthquakes are excluded because they cannot be predicted from weather.

## Historical events

- The historical catalogue is a small curated sample of documented Indian disasters with dates, reported impacts and source attribution.
- Figures can differ between agencies and may be revised. Replay weather is reconstructed, not observed.

## Alerts

- All bulletins shipped with the demonstration are fictional samples and are labelled as such.
- No live IMD, NDMA or CAP feed is connected by default.

## SOS

- An SOS is saved to the browser's IndexedDB before any delivery attempt, with its original device timestamp.
- Offline records show PENDING — OFFLINE and are retried with exponential backoff when connectivity returns.
- A record is shown as SENT only after the backend confirms receipt. ACCEPTED and later states require a volunteer action on the backend.
- Delivery is idempotent: retries reuse a client-generated identifier and do not create duplicates.
- ATLAS does not contact emergency services, send SMS or email, or place telephone calls. In immediate danger, call 112.

## Volunteer matching and privacy

- Only verified, available volunteers whose response area and training match a request receive it in the in-app inbox.
- Before assignment, a volunteer sees an approximate area only.
- Precise coordinates, contact details and emergency-profile data are revealed only after assignment and only when the requester consented to location sharing.
- Notifications are in-app polling only. No browser push, SMS, email or telephone provider is configured.

## Assistant

- The assistant is general-purpose when a generative model is configured on the backend.
- Without a model, ATLAS runs an offline knowledge mode that answers platform and preparedness questions from bundled material and clearly states the limitation.
- The assistant never has permission to read another user's emergency profile or precise location.
