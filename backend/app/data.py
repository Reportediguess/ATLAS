"""Static demonstration catalogues served by the backend.

Nothing in this module is a live feed. Alerts are fictional samples with
now-relative validity windows, and the historical sample is deliberately small
and attributed. The frontend ships a larger curated copy for offline use.
"""

from __future__ import annotations

from typing import Any

from .utils import iso_hours_from_now

ALERT_TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "alert-cyclone-bob-01",
        "hazard": "Cyclone",
        "severity": "orange",
        "title": "Cyclone watch — Bay of Bengal (SAMPLE)",
        "shortTitle": "Cyclone watch, Odisha coast",
        "region": "Odisha coast",
        "areas": ["Puri", "Khordha", "Ganjam", "Jagatsinghpur"],
        "issued_hours_ago": 5,
        "valid_hours_ahead": 31,
        "sourceName": "Sample bulletin (not IMD)",
        "sourceUrl": None,
        "bulletinId": "DEMO-IMD-CYC-001",
        "status": "Demo watch",
        "instructions": [
            "This is demonstration content — verify all warnings with IMD and local authorities.",
            "In a real cyclone watch, secure loose objects and identify your nearest cyclone shelter.",
            "Keep phones charged, store drinking water and essential medicines.",
            "Follow official evacuation orders immediately if issued.",
        ],
        "affectedPopulation": 2400000,
        "polygon": [[21.7, 85.2], [21.9, 87.4], [19.4, 87.2], [19.1, 84.9]],
        "confidenceNote": "Sample track and timing. No official storm-track data is connected.",
    },
    {
        "id": "alert-rain-kerala-02",
        "hazard": "Flood",
        "severity": "orange",
        "title": "Heavy rainfall watch — central Kerala (SAMPLE)",
        "shortTitle": "Heavy rain watch, Kerala",
        "region": "Kerala",
        "areas": ["Idukki", "Wayanad", "Ernakulam", "Pathanamthitta"],
        "issued_hours_ago": 2.5,
        "valid_hours_ahead": 21.5,
        "sourceName": "Sample bulletin (not IMD)",
        "sourceUrl": None,
        "bulletinId": "DEMO-IMD-RAIN-014",
        "status": "Demo watch",
        "instructions": [
            "Demonstration only. Check IMD rainfall warnings before travelling.",
            "Avoid crossing flooded roads or bridges; 15 cm of moving water can knock a person down.",
            "Move to higher ground if water begins to rise around your home.",
            "Landslide-prone slopes should be evacuated early during prolonged rain.",
        ],
        "affectedPopulation": 1800000,
        "polygon": [[11.8, 75.4], [11.6, 77.4], [9.2, 77.3], [9.1, 75.2]],
        "confidenceNote": "Sample warning polygon. Not an official nowcast.",
    },
    {
        "id": "alert-heat-rajasthan-03",
        "hazard": "Heatwave",
        "severity": "yellow",
        "title": "Heat advisory — western Rajasthan (SAMPLE)",
        "shortTitle": "Heat advisory, Rajasthan",
        "region": "Western Rajasthan",
        "areas": ["Jodhpur", "Jaisalmer", "Barmer", "Bikaner"],
        "issued_hours_ago": 9,
        "valid_hours_ahead": 39,
        "sourceName": "Sample bulletin (not IMD)",
        "sourceUrl": None,
        "bulletinId": "DEMO-IMD-HEAT-007",
        "status": "Demo advisory",
        "instructions": [
            "Demonstration only. Follow IMD and district health advisories.",
            "Avoid outdoor exertion between 12:00 and 16:00.",
            "Drink water regularly even if you do not feel thirsty.",
            "Check on older people, outdoor workers and anyone living alone.",
        ],
        "affectedPopulation": 900000,
        "polygon": [[28.4, 69.6], [28.6, 74.4], [25.2, 74.8], [25.0, 69.9]],
        "confidenceNote": "Sample advisory. Not an official heatwave declaration.",
    },
    {
        "id": "alert-storm-assam-04",
        "hazard": "Thunderstorm",
        "severity": "yellow",
        "title": "Thunderstorm advisory — lower Assam (SAMPLE)",
        "shortTitle": "Storm advisory, Assam",
        "region": "Lower Assam",
        "areas": ["Kamrup Metropolitan", "Nagaon", "Morigaon", "Darrang"],
        "issued_hours_ago": 1,
        "valid_hours_ahead": 11,
        "sourceName": "Sample bulletin (not IMD)",
        "sourceUrl": None,
        "bulletinId": "DEMO-IMD-STOR-022",
        "status": "Demo advisory",
        "instructions": [
            "Demonstration only. Check IMD nowcasts for your district.",
            "Move indoors when thunder is heard; avoid isolated trees and open fields.",
            "Unplug sensitive electronics if lightning is nearby.",
            "Avoid riverbanks and low-lying areas during intense rain.",
        ],
        "affectedPopulation": 620000,
        "polygon": [[26.6, 90.6], [26.7, 93.2], [25.2, 93.1], [25.1, 90.5]],
        "confidenceNote": "Sample advisory. No radar or lightning data connected.",
    },
    {
        "id": "alert-flood-assam-05",
        "hazard": "Flood",
        "severity": "red",
        "title": "Flood watch — Brahmaputra valley (SAMPLE)",
        "shortTitle": "Flood watch, Brahmaputra valley",
        "region": "Assam",
        "areas": ["Dibrugarh", "Jorhat", "Golaghat", "Sivasagar", "Majuli"],
        "issued_hours_ago": 7,
        "valid_hours_ahead": 41,
        "sourceName": "Sample bulletin (not IMD/CWC)",
        "sourceUrl": None,
        "bulletinId": "DEMO-CWC-FLOOD-003",
        "status": "Demo watch",
        "instructions": [
            "Demonstration only. Check CWC and ASDMA flood bulletins.",
            "Prepare an emergency bag with documents, medicines and drinking water.",
            "Move livestock and valuables to higher ground.",
            "Do not ignore evacuation instructions from district authorities.",
        ],
        "affectedPopulation": 3200000,
        "polygon": [[27.9, 93.6], [27.8, 95.6], [26.0, 95.4], [26.1, 92.9]],
        "confidenceNote": "Sample flood watch. River-gauge data is not connected.",
    },
]


def demo_alerts() -> list[dict[str, Any]]:
    alerts = []
    for template in ALERT_TEMPLATES:
        item = {k: v for k, v in template.items() if not k.endswith("_hours_ago") and not k.endswith("_hours_ahead")}
        item["issuedAt"] = iso_hours_from_now(-template["issued_hours_ago"])
        item["validUntil"] = iso_hours_from_now(template["valid_hours_ahead"])
        item["isDemo"] = True
        item["official"] = False
        alerts.append(item)
    return alerts


ALERT_META = {
    "isDemo": True,
    "official": False,
    "notice": "Sample bulletins only. No IMD, NDMA, CWC or CAP feed is connected.",
    "disclaimer": (
        "These bulletins are fictional demonstration content. They must not be used for safety "
        "decisions. Consult IMD, NDMA, CWC and your district administration for real warnings."
    ),
}


DISASTER_SAMPLE: list[dict[str, Any]] = [
    {
        "id": "odisha-super-cyclone-1999",
        "name": "1999 Odisha Super Cyclone",
        "type": "Cyclone",
        "subtitle": "Category 5-equivalent Bay of Bengal cyclone",
        "dateStart": "1999-10-29",
        "dateEnd": "1999-11-01",
        "state": "Odisha",
        "district": "Jagatsinghpur / Ersama",
        "lat": 20.25,
        "lon": 86.55,
        "severity": 5,
        "severityLabel": "Extremely severe cyclonic storm",
        "deaths": 9887,
        "affected": 20000000,
        "damageUsd": 4500000000,
        "sources": [
            {"name": "NDMA / Government of Odisha", "url": "https://ndma.gov.in/"},
            {"name": "IMD cyclone records", "url": "https://mausam.imd.gov.in/"},
        ],
        "verification": "Figures compiled from public records; often revised between agencies.",
        "figureNote": "Death tolls vary by source and may include missing persons.",
    },
    {
        "id": "uttarakhand-floods-2013",
        "name": "2013 Uttarakhand Floods",
        "type": "Flood",
        "subtitle": "Cloudburst and glacial-lake outburst sequence",
        "dateStart": "2013-06-16",
        "dateEnd": "2013-06-30",
        "state": "Uttarakhand",
        "district": "Rudraprayag / Chamoli / Uttarkashi",
        "lat": 30.28,
        "lon": 79.02,
        "severity": 5,
        "severityLabel": "Catastrophic flooding",
        "deaths": 5748,
        "affected": 900000,
        "damageUsd": 3700000000,
        "sources": [
            {"name": "NDMA", "url": "https://ndma.gov.in/"},
            {"name": "Government of Uttarakhand", "url": "https://uttarakhand.gov.in/"},
        ],
        "verification": "Deaths and damage are widely cited estimates, not a reconciled record.",
        "figureNote": "Official and independent counts differ substantially.",
    },
    {
        "id": "kerala-floods-2018",
        "name": "2018 Kerala Floods",
        "type": "Flood",
        "subtitle": "Extreme monsoon rainfall across the Western Ghats",
        "dateStart": "2018-08-08",
        "dateEnd": "2018-08-31",
        "state": "Kerala",
        "district": "Idukki / Ernakulam / Pathanamthitta",
        "lat": 10.0,
        "lon": 76.5,
        "severity": 4,
        "severityLabel": "Severe widespread flooding",
        "deaths": 483,
        "affected": 5400000,
        "damageUsd": 5600000000,
        "sources": [
            {"name": "Government of Kerala", "url": "https://kerala.gov.in/"},
            {"name": "NDMA", "url": "https://ndma.gov.in/"},
        ],
        "verification": "Compiled from state and national public records.",
        "figureNote": "Damage estimates include public and private losses.",
    },
    {
        "id": "bhuj-earthquake-2001",
        "name": "2001 Bhuj Earthquake",
        "type": "Earthquake",
        "subtitle": "Mw 7.7 intraplate earthquake in Kutch",
        "dateStart": "2001-01-26",
        "dateEnd": "2001-01-26",
        "state": "Gujarat",
        "district": "Kutch",
        "lat": 23.42,
        "lon": 70.23,
        "severity": 5,
        "severityLabel": "Major destructive earthquake",
        "deaths": 20023,
        "affected": 6300000,
        "damageUsd": 4600000000,
        "sources": [
            {"name": "USGS earthquake catalogue", "url": "https://earthquake.usgs.gov/"},
            {"name": "NDMA", "url": "https://ndma.gov.in/"},
        ],
        "verification": "Earthquake magnitude and casualties from public scientific records.",
        "figureNote": "Earthquakes cannot be predicted from weather; included for historical context only.",
    },
    {
        "id": "south-india-heatwave-2015",
        "name": "2015 South India Heatwave",
        "type": "Heatwave",
        "subtitle": "Prolonged pre-monsoon heat across the Deccan",
        "dateStart": "2015-05-01",
        "dateEnd": "2015-06-10",
        "state": "Telangana / Andhra Pradesh",
        "district": "Hyderabad / Guntur / East Godavari",
        "lat": 17.4,
        "lon": 78.5,
        "severity": 4,
        "severityLabel": "Severe heatwave",
        "deaths": 2200,
        "affected": 100000000,
        "damageUsd": None,
        "sources": [
            {"name": "IMD", "url": "https://mausam.imd.gov.in/"},
            {"name": "NDMA heat action plans", "url": "https://ndma.gov.in/"},
        ],
        "verification": "Heat-related mortality is difficult to attribute and often undercounted.",
        "figureNote": "Different agencies report different heat-related death tolls.",
    },
    {
        "id": "sikkim-glo-2023",
        "name": "2023 South Lhonak GLOF",
        "type": "Landslide / GLOF",
        "subtitle": "Glacial lake outburst flood in the Teesta basin",
        "dateStart": "2023-10-03",
        "dateEnd": "2023-10-10",
        "state": "Sikkim",
        "district": "Mangan / Gangtok",
        "lat": 27.6,
        "lon": 88.6,
        "severity": 4,
        "severityLabel": "Destructive GLOF",
        "deaths": 90,
        "affected": 88000,
        "damageUsd": 300000000,
        "sources": [
            {"name": "Sikkim State Disaster Management Authority", "url": "https://sikkimsdma.gov.in/"},
            {"name": "NDMA", "url": "https://ndma.gov.in/"},
        ],
        "verification": "Preliminary public figures; recovery and damage assessments continued.",
        "figureNote": "Reconstructed weather context is illustrative.",
    },
]


DISASTER_META = {
    "isDemo": True,
    "notice": "Curated public-record sample. Not an exhaustive disaster inventory.",
    "disclaimer": (
        "Historical figures are compiled from public sources and may be incomplete, disputed or "
        "revised. Weather values in a replay are reconstructions unless marked as official observations."
    ),
}
