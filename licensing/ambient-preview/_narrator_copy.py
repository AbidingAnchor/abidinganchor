from pathlib import Path

updates = {
    "en.json": (
        "Preview a voice on its own, or with background music. Then use it for this prayer.",
        "Preview a voice, then use it for this prayer.",
        "Voice only",
        "Preview",
    ),
    "es.json": (
        "Escucha una muestra sola o con música de fondo. Luego úsala en esta oración.",
        "Escucha una muestra y úsala en esta oración.",
        "Solo voz",
        "Muestra",
    ),
    "fr.json": (
        "Écoutez un extrait seul, ou avec une musique de fond. Utilisez-le ensuite pour cette prière.",
        "Écoutez un extrait, puis utilisez-le pour cette prière.",
        "Voix seule",
        "Extrait",
    ),
    "de.json": (
        "Hören Sie eine Probe allein oder mit Hintergrundmusik. Danach gilt sie für dieses Gebet.",
        "Hören Sie eine Probe und verwenden Sie sie für dieses Gebet.",
        "Nur Stimme",
        "Probe",
    ),
    "pt.json": (
        "Ouça uma amostra sozinha ou com música de fundo. Depois use-a nesta oração.",
        "Ouça uma amostra e use-a nesta oração.",
        "Só a voz",
        "Amostra",
    ),
    "it.json": (
        "Ascolta un breve assaggio da sola o con la musica di sottofondo. Poi usala per questa preghiera.",
        "Ascolta un breve assaggio, poi usalo per questa preghiera.",
        "Solo voce",
        "Assaggio",
    ),
    "ro.json": (
        "Ascultă o mostră scurtă, singură sau cu muzică de fundal. Apoi folosește-o pentru această rugăciune.",
        "Ascultă o mostră, apoi folosește-o pentru această rugăciune.",
        "Doar vocea",
        "Mostră",
    ),
    "ru.json": (
        "Послушайте короткий образец без музыки или с тихим фоном. Затем используйте его для этой молитвы.",
        "Послушайте образец, затем используйте его для этой молитвы.",
        "Только голос",
        "Образец",
    ),
    "zh.json": (
        "可以只听人声，也可以加上背景音乐。然后用这个声音来读这段祷告。",
        "先听一段人声，再用于这段祷告。",
        "仅人声",
        "试听",
    ),
    "ko.json": (
        "목소리만, 또는 배경 음악과 함께 짧게 들어 보세요. 그다음 이 기도에 사용합니다.",
        "목소리를 짧게 들어 본 다음 이 기도에 사용합니다.",
        "음성만",
        "미리듣기",
    ),
    "hi.json": (
        "आवाज़ अकेले या पृष्ठभूमि संगीत के साथ सुनें। फिर इसे इस प्रार्थना के लिए चुनें।",
        "आवाज़ सुनें, फिर इसे इस प्रार्थना के लिए चुनें।",
        "केवल आवाज़",
        "पूर्वावलोकन",
    ),
    "tl.json": (
        "Pakinggan ang maikling sample nang mag-isa, o may background na musika. Pagkatapos ay gamitin ito sa panalanging ito.",
        "Pakinggan ang sample, pagkatapos ay gamitin ito sa panalanging ito.",
        "Boses lang",
        "Sample",
    ),
}

root = Path(r"c:\Users\andre\Desktop\AbidingAnchor-2.0\src\locales")
for name, (old_lead, new_lead, old_voice, new_voice) in updates.items():
    path = root / name
    text = path.read_text(encoding="utf-8")
    if old_lead not in text or old_voice not in text:
        raise SystemExit(f"missing string in {name}")
    text = text.replace(old_lead, new_lead, 1).replace(f'"voiceOnly": "{old_voice}"', f'"voiceOnly": "{new_voice}"', 1)
    path.write_text(text, encoding="utf-8")
    print(name)
