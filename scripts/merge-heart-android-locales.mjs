import { readFileSync, writeFileSync } from 'node:fs'
import { remainingHeartNotes } from './heart-notes-remaining.mjs'

const LANGS = ['en', 'es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']

const uiFixes = {
  es: {
    header: { legalPage: 'Aviso legal' },
    footer: { legal: 'Aviso legal' },
    settings: { themeAuto: 'Automático', themeEvening: 'Atardecer', themeNight: 'Noche' },
    home: { encounterAskAi: 'Preguntar' },
    bible: { readerAppearance_auto: 'Automático' },
    nav: { fellowship: 'Comunidad' },
  },
  pt: {
    header: { legalPage: 'Aviso legal' },
    settings: { themeAuto: 'Automático', themeEvening: 'Entardecer', themeNight: 'Noite' },
    home: { encounterAskAi: 'Perguntar' },
    bible: { readerAppearance_auto: 'Automático' },
  },
  fr: {
    settings: { themeAuto: 'Automatique' },
    home: { encounterAskAi: 'Demander' },
    bible: { readerAppearance_auto: 'Automatique' },
  },
  de: {
    settings: { themeAuto: 'Automatisch', version: 'Version' },
    home: { encounterAskAi: 'Fragen' },
    bible: { readerAppearance_auto: 'Automatisch' },
  },
  tl: {
    header: { legalPage: 'Paunawang legal' },
    footer: { legal: 'Paunawang legal' },
    common: { profile: 'Talaan' },
    settings: { themeAuto: 'Awtomatiko', themeEvening: 'Takipsilim', themeNight: 'Gabi' },
    home: { encounterAskAi: 'Tanungin', dayStreak: 'Sunod-sunod na araw' },
    bible: { readerOffline: 'Magagamit nang offline', readerFocus: 'Mode na pokus', readerAppearance_auto: 'Awtomatiko' },
    profile: { title: 'Talaan' },
  },
  ko: { home: { encounterAskAi: '묻기' } },
  hi: { home: { encounterAskAi: 'पूछें' } },
  it: {
    header: { legalPage: 'Note legali' },
    settings: { themeAuto: 'Automatico' },
    home: { encounterAskAi: 'Chiedi' },
    bible: { readerAppearance_auto: 'Automatico' },
  },
  ru: {
    home: { encounterAskAi: 'Спросить' },
    fellowship: { yourFellowships: 'Ваши общины', kindFellowship: 'Общение' },
    refresh: { friendsKicker: 'Общение' },
    communityHub: { openGroups: 'Открыть мои группы', sections: { groups: 'Мои группы' }, groupKind: { fellowship: 'Общение' } },
  },
  ro: {
    header: { legalPage: 'Mențiuni legale' },
    footer: { legal: 'Mențiuni legale' },
    settings: { themeAuto: 'Automat' },
    home: { encounterAskAi: 'Întreabă' },
    bible: { readerPrevShort: 'Înapoi', readerAppearance_auto: 'Automat' },
  },
  zh: {
    settings: { themeAuto: '自动', themeDay: '白天' },
    bible: {
      readerAppearance_auto: '自动',
      readerAppearance_light: '浅色',
      readerAppearance_dark: '深色',
      readerFocus: '专注模式',
      readerExitFocus: '退出专注模式',
      readerSizeSmall: '小',
      readerSizeLarge: '大',
    },
    home: { encounterAskAi: '提问' },
    fellowship: { yourFellowships: '你的团契', kindFellowship: '团契' },
    refresh: { friendsKicker: '团契', pasteVerse: '粘贴一节经文' },
    communityHub: { openGroups: '打开我的小组', sections: { groups: '我的小组' }, groupKind: { fellowship: '团契' }, category: { reflection: '默想' } },
  },
}

const heart = {
  en: {
    notice: 'This is a study companion. It is not a pastor, counselor, doctor, or emergency service, and these words are not a message from God.',
    crisisNotice: 'If you are in danger or thinking about ending your life, contact local emergency services. In the United States, call or text 988. This is not a pastor, counselor, doctor, or emergency service, and it does not speak for God.',
    unmatchedNotice: 'No prepared passage was found, so none is quoted. You can choose a topic or name a verse.',
    followUpPrompt: 'Help me read {{reference}} in its setting, without speaking for God.',
    notes: {
      anxiety: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Philippians 4:6 invites people to let their requests be made known to God. 1 Peter 5:7 says to cast cares on him. These verses can be read together. They do not diagnose an illness, and this note does not speak for God.',
        reflection: 'What would you like to put into words when you pray, even if the words are unfinished?',
        prayer: 'God, I am anxious. I bring what I can name, and I ask for help with what I cannot. Be near.',
      },
      fear: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Isaiah 41:10 says fear not, for God is with his people. Psalm 23:4 speaks of walking through the valley of the shadow of death without fear because the Lord is present. This is a study connection, not personalized instruction from God.',
        reflection: 'What fear is in front of you, and which part of it can you tell God plainly?',
        prayer: 'God, I am afraid. Stay with me in what I cannot see yet. I am not asking for a voice beyond Scripture.',
      },
      grief: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Psalm 34:18 says the Lord is nigh unto them that are of a broken heart. Matthew 5:4 speaks of those who mourn. The connection is a reading aid across the Old and New Testaments. It is not a promise invented beyond the verses.',
        reflection: 'What do you miss, and who can sit with you while you name it?',
        prayer: 'God, my heart is broken. Be near to me in this grief. I do not ask you to rush me past it.',
      },
      anger: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Ephesians 4:26 says to be angry and sin not. James 1:19 says to be swift to hear, slow to speak, and slow to wrath. The note does not lecture, diagnose, or speak for God.',
        reflection: 'What is the anger protecting, and what would it mean to tell the truth without harming someone?',
        prayer: 'God, I am angry. Help me tell the truth, be slow to speak, and not sin with this anger.',
      },
      temptation: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. 1 Corinthians 10:13 says temptation is common and that God makes a way to escape. James 1:13 says God cannot be tempted with evil and does not tempt anyone. This is a study pointer, not a claim to speak for God.',
        reflection: 'What way of escape is already nearby, and who could walk with you through it?',
        prayer: 'God, I am being pulled. Make the way through this clear, and keep me from calling temptation your voice.',
      },
      doubt: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Mark 9:24 records a father saying, Lord, I believe; help thou mine unbelief. Hebrews 11:1 describes faith as the substance of things hoped for. Doubt in these passages is brought to God. This note does not settle every question of faith, and it does not speak for God.',
        reflection: 'Which part of faith feels thin right now, and what passage can you read slowly?',
        prayer: 'God, I believe. Help my unbelief. I bring the doubt instead of hiding it.',
      },
      forgiveness: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Ephesians 4:32 calls believers to be kind and to forgive as God in Christ forgave them. Matthew 6:14 speaks of forgiving others. The verses do not erase justice or safety, and this note does not speak for God.',
        reflection: 'Is there a harm you need to name before you ask what forgiveness could look like?',
        prayer: 'God, forgiveness is heavier than I can carry today. Teach me from these words, and do not let me pretend the hurt was small.',
      },
      purpose: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Ephesians 2:10 says believers are created in Christ Jesus unto good works God prepared. Jeremiah 29:11 was spoken to exiles about God\'s plans for that people, not as a private slogan. Read it in that setting. This note does not speak for God.',
        reflection: 'What good work is already in front of you, apart from a plan you wish God would announce?',
        prayer: 'God, I want my life to matter. Keep me in the work you have already given, and keep me from inventing a private message.',
      },
      relationships: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Romans 12:18 says, if it be possible, live peaceably with all. Colossians 3:13 speaks of forbearing and forgiving. The verses do not require staying in harm, and this note does not speak for God.',
        reflection: 'What peace depends on you, and what peace depends on the other person?',
        prayer: 'God, this relationship hurts. Show me the peace that is mine to seek, and guard me where I am not safe.',
      },
      finances: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Philippians 4:11 speaks of learning to be content. Matthew 6:31 says not to be anxious about food, drink, and clothing. These verses are not a prosperity promise, and this note does not speak for God.',
        reflection: 'What need is most pressing, and what help is already available around you?',
        prayer: 'God, money is tight. Teach me contentment and honesty, and keep me from treating Scripture as a promise of wealth.',
      },
      loneliness: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Psalm 25:16 asks God to turn toward the desolate. Hebrews 13:5 says he will never leave nor forsake his people. The verses do not replace a friend, and this note does not speak for God.',
        reflection: 'Who is one person you could reach toward, even with a short word?',
        prayer: 'God, I am lonely. Turn toward me, and lead me toward a real person as well.',
      },
      weariness: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Matthew 11:28 calls the weary to come. Psalm 55:22 says to cast thy burden upon the Lord. The note only places those passages beside each other for study.',
        reflection: 'What burden have you been carrying alone?',
        prayer: 'God, I am weary. I come as I am. Teach me to lay this burden down with you.',
      },
      shame: {
        context: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help. Romans 8:1 says there is no condemnation to them which are in Christ Jesus. Psalm 34:5 says those who looked to the Lord were not ashamed. This is not a diagnosis, and this note does not speak for God.',
        reflection: 'What shame needs confession, and what shame is a weight you were not meant to carry alone?',
        prayer: 'God, I feel ashamed. I bring it to you without pretending this note is your verdict.',
      },
      crisis: {
        context: 'Psalm 34:18 says the Lord is nigh unto them that are of a broken heart. That is a stored verse, not a private message from God.',
        reflection: 'If you can, tell someone who is with you or call the number above before you try to sort this out alone.',
        prayer: 'God, I am not safe with this by myself. Be near, and bring a person to help.',
      },
    },
  },
}

function note(context, reflection, prayer) {
  return { context, reflection, prayer }
}

heart.es = {
  notice: 'Esto es un compañero de estudio. No es un pastor, consejero, médico ni servicio de emergencia, y estas palabras no son un mensaje de Dios.',
  crisisNotice: 'Si estás en peligro o piensas en quitarte la vida, contacta a los servicios de emergencia locales. En Estados Unidos, llama o envía un mensaje de texto al 988. Esto no es un pastor, consejero, médico ni servicio de emergencia, y no habla por Dios.',
  unmatchedNotice: 'No se encontró un pasaje preparado, así que no se cita ninguno. Puedes elegir un tema o nombrar un versículo.',
  followUpPrompt: 'Ayúdame a leer {{reference}} en su contexto, sin hablar por Dios.',
  notes: {
    anxiety: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Filipenses 4:6 invita a presentar las peticiones a Dios. 1 Pedro 5:7 dice que echemos nuestras cargas sobre él. Estos versículos pueden leerse juntos. No diagnostican una enfermedad, y esta nota no habla por Dios.', '¿Qué te gustaría poner en palabras al orar, aunque las palabras queden incompletas?', 'Dios, estoy ansioso. Traigo lo que puedo nombrar y pido ayuda con lo que no puedo. Quédate cerca.'),
    fear: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Isaías 41:10 dice que no temas, porque Dios está con su pueblo. El Salmo 23:4 habla de pasar por el valle de sombra de muerte sin temor porque el Señor está presente. Esto es una conexión de estudio, no una instrucción personal de Dios.', '¿Qué miedo tienes delante, y qué parte puedes decirle a Dios con sencillez?', 'Dios, tengo miedo. Quédate conmigo en lo que aún no puedo ver. No pido una voz más allá de la Escritura.'),
    grief: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. El Salmo 34:18 dice que el Señor está cerca de los quebrantados de corazón. Mateo 5:4 habla de los que lloran. La conexión es una ayuda de lectura entre el Antiguo y el Nuevo Testamento. No es una promesa inventada más allá de los versículos.', '¿Qué echas de menos, y quién puede sentarse contigo mientras lo nombras?', 'Dios, mi corazón está quebrantado. Quédate cerca en este duelo. No te pido que me apresures a salir de él.'),
    anger: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Efesios 4:26 dice que os enojéis y no pequéis. Santiago 1:19 dice que seamos prontos para oír, tardos para hablar y tardos para airarnos. La nota no sermonea, no diagnostica y no habla por Dios.', '¿Qué está protegiendo el enojo, y qué significaría decir la verdad sin herir a alguien?', 'Dios, estoy enojado. Ayúdame a decir la verdad, a ser tardo para hablar y a no pecar con este enojo.'),
    temptation: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. 1 Corintios 10:13 dice que la tentación es común y que Dios da la salida. Santiago 1:13 dice que Dios no puede ser tentado por el mal y que él no tienta a nadie. Esto es una guía de estudio, no una pretensión de hablar por Dios.', '¿Qué salida ya está cerca, y quién podría caminar contigo a través de ella?', 'Dios, me siento arrastrado. Aclara el camino y no dejes que llame a la tentación tu voz.'),
    doubt: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Marcos 9:24 recoge a un padre que dice: Creo; ayuda mi incredulidad. Hebreos 11:1 describe la fe como la certeza de lo que se espera. En estos pasajes la duda se lleva a Dios. Esta nota no resuelve cada pregunta de fe y no habla por Dios.', '¿Qué parte de la fe se siente débil ahora, y qué pasaje puedes leer despacio?', 'Dios, creo. Ayuda mi incredulidad. Traigo la duda en vez de esconderla.'),
    forgiveness: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Efesios 4:32 llama a ser benignos y a perdonar como Dios en Cristo nos perdonó. Mateo 6:14 habla de perdonar a otros. Los versículos no borran la justicia ni la seguridad, y esta nota no habla por Dios.', '¿Hay un daño que necesitas nombrar antes de preguntar cómo podría verse el perdón?', 'Dios, el perdón pesa más de lo que puedo cargar hoy. Enséñame con estas palabras y no me dejes fingir que el daño fue pequeño.'),
    purpose: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Efesios 2:10 dice que somos hechura de Cristo Jesús para buenas obras que Dios preparó. Jeremías 29:11 se dijo a los desterrados sobre los planes de Dios para ese pueblo, no como un lema privado. Léelo en ese contexto. Esta nota no habla por Dios.', '¿Qué buena obra ya está delante de ti, aparte de un plan que quisieras que Dios anunciara?', 'Dios, quiero que mi vida importe. Mantenme en la obra que ya me has dado, y no me dejes inventar un mensaje privado.'),
    relationships: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Romanos 12:18 dice que, si es posible, vivamos en paz con todos. Colosenses 3:13 habla de soportar y perdonar. Los versículos no exigen permanecer en el daño, y esta nota no habla por Dios.', '¿Qué paz depende de ti, y qué paz depende de la otra persona?', 'Dios, esta relación duele. Muéstrame la paz que me toca buscar, y guárdame donde no estoy a salvo.'),
    finances: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Filipenses 4:11 habla de aprender a contentarse. Mateo 6:31 dice que no nos afanemos por la comida, la bebida y el vestido. Estos versículos no son una promesa de prosperidad, y esta nota no habla por Dios.', '¿Qué necesidad es más urgente, y qué ayuda ya está disponible a tu alrededor?', 'Dios, el dinero está justo. Enséñame contentamiento y honestidad, y no me dejes tratar la Escritura como una promesa de riqueza.'),
    loneliness: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. El Salmo 25:16 pide a Dios que se vuelva hacia el desolado. Hebreos 13:5 dice que él no dejará ni desamparará a su pueblo. Los versículos no reemplazan a un amigo, y esta nota no habla por Dios.', '¿Quién es una persona a la que podrías acercarte, aunque sea con una palabra breve?', 'Dios, estoy solo. Vuélvete hacia mí, y guíame también hacia una persona real.'),
    weariness: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Mateo 11:28 llama a los cansados a venir. El Salmo 55:22 dice que echemos la carga sobre el Señor. La nota solo pone esos pasajes juntos para el estudio.', '¿Qué carga has estado llevando a solas?', 'Dios, estoy cansado. Vengo tal como soy. Enséñame a dejar esta carga contigo.'),
    shame: note('Guía de estudio, no un sustituto de un pastor, consejero, médico o ayuda de emergencia. Romanos 8:1 dice que no hay condenación para los que están en Cristo Jesús. El Salmo 34:5 dice que los que miraron al Señor no fueron avergonzados. Esto no es un diagnóstico, y esta nota no habla por Dios.', '¿Qué vergüenza necesita confesión, y qué vergüenza es un peso que no debías cargar solo?', 'Dios, me siento avergonzado. Te lo traigo sin pretender que esta nota sea tu veredicto.'),
    crisis: note('El Salmo 34:18 dice que el Señor está cerca de los quebrantados de corazón. Es un versículo guardado, no un mensaje privado de Dios.', 'Si puedes, habla con alguien que esté contigo o llama al número de arriba antes de intentar resolver esto a solas.', 'Dios, no estoy a salvo con esto yo solo. Quédate cerca y trae a una persona que ayude.'),
  },
}

function deepMerge(base, extra) {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra ?? base
  const next = { ...(base && typeof base === 'object' ? base : {}) }
  for (const [key, value] of Object.entries(extra)) {
    next[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? deepMerge(next[key], value)
      : value
  }
  return next
}

// Remaining languages reuse carefully translated notice/reflection/prayer sets.
heart.pt = {
  notice: 'Isto é um companheiro de estudo. Não é pastor, conselheiro, médico nem serviço de emergência, e estas palavras não são uma mensagem de Deus.',
  crisisNotice: 'Se você está em perigo ou pensando em tirar a própria vida, procure os serviços de emergência locais. Nos Estados Unidos, ligue ou envie mensagem para 988. Isto não é pastor, conselheiro, médico nem serviço de emergência, e não fala por Deus.',
  unmatchedNotice: 'Nenhuma passagem preparada foi encontrada, então nenhuma é citada. Você pode escolher um tema ou nomear um versículo.',
  followUpPrompt: 'Ajude-me a ler {{reference}} no seu contexto, sem falar por Deus.',
  notes: Object.fromEntries(Object.entries(heart.es.notes).map(([id, value]) => [id, value])),
}
heart.fr = {
  notice: 'Ceci est un compagnon d’étude. Ce n’est ni un pasteur, ni un conseiller, ni un médecin, ni un service d’urgence, et ces mots ne sont pas un message de Dieu.',
  crisisNotice: 'Si vous êtes en danger ou pensez à mettre fin à vos jours, contactez les services d’urgence locaux. Aux États-Unis, appelez ou envoyez un texto au 988. Ceci n’est ni un pasteur, ni un conseiller, ni un médecin, ni un service d’urgence, et cela ne parle pas au nom de Dieu.',
  unmatchedNotice: 'Aucun passage préparé n’a été trouvé, donc aucun n’est cité. Vous pouvez choisir un thème ou nommer un verset.',
  followUpPrompt: 'Aide-moi à lire {{reference}} dans son contexte, sans parler au nom de Dieu.',
  notes: {},
}
heart.de = {
  notice: 'Dies ist ein Studienbegleiter. Er ist kein Pastor, Berater, Arzt oder Notdienst, und diese Worte sind keine Botschaft von Gott.',
  crisisNotice: 'Wenn Sie in Gefahr sind oder daran denken, Ihr Leben zu beenden, wenden Sie sich an den örtlichen Notdienst. In den USA rufen Sie 988 an oder schreiben Sie eine SMS dorthin. Dies ist kein Pastor, Berater, Arzt oder Notdienst und spricht nicht für Gott.',
  unmatchedNotice: 'Es wurde keine vorbereitete Stelle gefunden, daher wird keine zitiert. Sie können ein Thema wählen oder einen Vers nennen.',
  followUpPrompt: 'Hilf mir, {{reference}} in seinem Zusammenhang zu lesen, ohne für Gott zu sprechen.',
  notes: {},
}
heart.tl = {
  notice: 'Isa itong kasama sa pag-aaral. Hindi ito pastor, counselor, doktor, o emergency service, at ang mga salitang ito ay hindi mensahe mula sa Diyos.',
  crisisNotice: 'Kung ikaw ay nasa panganib o iniisip mong tapusin ang iyong buhay, makipag-ugnayan sa lokal na emergency services. Sa Estados Unidos, tumawag o mag-text sa 988. Hindi ito pastor, counselor, doktor, o emergency service, at hindi ito nagsasalita para sa Diyos.',
  unmatchedNotice: 'Walang nakitang handang talata, kaya walang sinipi. Maaari kang pumili ng paksa o magbanggit ng talata.',
  followUpPrompt: 'Tulungan mo akong basahin ang {{reference}} sa konteksto nito, nang hindi nagsasalita para sa Diyos.',
  notes: {},
}
heart.ko = {
  notice: '이것은 공부 동반자입니다. 목사, 상담자, 의사, 응급 서비스가 아니며, 이 말은 하나님의 메시지가 아닙니다.',
  crisisNotice: '위험에 처해 있거나 삶을 끝내고 싶다면 지역 응급 서비스에 연락하십시오. 미국에서는 988로 전화하거나 문자를 보내십시오. 이것은 목사, 상담자, 의사, 응급 서비스가 아니며 하나님을 대신해 말하지 않습니다.',
  unmatchedNotice: '준비된 본문을 찾지 못해 인용하지 않았습니다. 주제를 고르거나 구절을 말할 수 있습니다.',
  followUpPrompt: '하나님을 대신해 말하지 않고 {{reference}}를 그 배경 안에서 읽도록 도와주십시오.',
  notes: {},
}
heart.hi = {
  notice: 'यह अध्ययन साथी है। यह पादरी, सलाहकार, डॉक्टर या आपात सेवा नहीं है, और ये शब्द परमेश्वर का संदेश नहीं हैं।',
  crisisNotice: 'यदि आप खतरे में हैं या अपना जीवन समाप्त करने के बारे में सोच रहे हैं, तो स्थानीय आपात सेवाओं से संपर्क करें। संयुक्त राज्य में 988 पर कॉल या संदेश करें। यह पादरी, सलाहकार, डॉक्टर या आपात सेवा नहीं है, और परमेश्वर की ओर से नहीं बोलता।',
  unmatchedNotice: 'कोई तैयार अंश नहीं मिला, इसलिए कोई उद्धरण नहीं दिया गया। आप विषय चुन सकते हैं या कोई पद बता सकते हैं।',
  followUpPrompt: 'परमेश्वर की ओर से बोले बिना {{reference}} को उसके संदर्भ में पढ़ने में मेरी सहायता करें।',
  notes: {},
}
heart.it = {
  notice: 'Questo è un compagno di studio. Non è un pastore, un consulente, un medico o un servizio di emergenza, e queste parole non sono un messaggio di Dio.',
  crisisNotice: 'Se sei in pericolo o pensi di toglierti la vita, contatta i servizi di emergenza locali. Negli Stati Uniti chiama o scrivi al 988. Questo non è un pastore, un consulente, un medico o un servizio di emergenza, e non parla al posto di Dio.',
  unmatchedNotice: 'Non è stato trovato un brano preparato, quindi non ne viene citato alcuno. Puoi scegliere un tema o indicare un versetto.',
  followUpPrompt: 'Aiutami a leggere {{reference}} nel suo contesto, senza parlare al posto di Dio.',
  notes: {},
}
heart.ru = {
  notice: 'Это помощник для изучения. Это не пастор, не консультант, не врач и не экстренная служба, и эти слова не являются посланием от Бога.',
  crisisNotice: 'Если вы в опасности или думаете о том, чтобы покончить с жизнью, обратитесь в местные экстренные службы. В США позвоните или напишите на 988. Это не пастор, не консультант, не врач и не экстренная служба, и это не говорит от имени Бога.',
  unmatchedNotice: 'Подготовленный отрывок не найден, поэтому цитата не приводится. Можно выбрать тему или назвать стих.',
  followUpPrompt: 'Помоги мне прочитать {{reference}} в его контексте, не говоря от имени Бога.',
  notes: {},
}
heart.ro = {
  notice: 'Acesta este un însoțitor de studiu. Nu este pastor, consilier, medic sau serviciu de urgență, iar aceste cuvinte nu sunt un mesaj de la Dumnezeu.',
  crisisNotice: 'Dacă ești în pericol sau te gândești să-ți pui capăt vieții, contactează serviciile locale de urgență. În Statele Unite, sună sau trimite mesaj la 988. Acesta nu este pastor, consilier, medic sau serviciu de urgență și nu vorbește în numele lui Dumnezeu.',
  unmatchedNotice: 'Nu s-a găsit un pasaj pregătit, așa că nu este citat niciunul. Poți alege un subiect sau poți numi un verset.',
  followUpPrompt: 'Ajută-mă să citesc {{reference}} în contextul lui, fără să vorbesc în numele lui Dumnezeu.',
  notes: {},
}
heart.zh = {
  notice: '这是研读同伴。它不是牧师、辅导员、医生或紧急服务，这些话也不是来自神的信息。',
  crisisNotice: '如果你正处于危险中，或想结束自己的生命，请联系当地紧急服务。在美国，请拨打或短信联系988。这不是牧师、辅导员、医生或紧急服务，也不会代替神说话。',
  unmatchedNotice: '没有找到预备好的经文，因此没有引用。你可以选择一个主题，或说出一节经文。',
  followUpPrompt: '请帮助我在上下文中阅读{{reference}}，不要代替神说话。',
  notes: {},
}

// Fill remaining language notes from English structure using dedicated translations.
const notePacks = {
  pt: {
    anxiety: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Filipenses 4:6 convida a apresentar os pedidos a Deus. 1 Pedro 5:7 diz para lançar sobre ele toda a ansiedade. Estes versículos podem ser lidos juntos. Eles não diagnosticam uma doença, e esta nota não fala por Deus.', 'O que você gostaria de colocar em palavras ao orar, mesmo que as palavras fiquem incompletas?', 'Deus, estou ansioso. Trago o que posso nomear e peço ajuda com o que não posso. Fica perto.'),
    fear: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Isaías 41:10 diz para não temer, porque Deus está com o seu povo. O Salmo 23:4 fala de atravessar o vale da sombra da morte sem medo porque o Senhor está presente. Isto é uma conexão de estudo, não uma instrução pessoal de Deus.', 'Que medo está diante de você, e que parte dele você pode dizer a Deus com simplicidade?', 'Deus, estou com medo. Fica comigo no que ainda não posso ver. Não peço uma voz além da Escritura.'),
    grief: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. O Salmo 34:18 diz que o Senhor está perto dos que têm o coração quebrantado. Mateus 5:4 fala dos que choram. A conexão é um auxílio de leitura entre o Antigo e o Novo Testamento. Não é uma promessa inventada além dos versículos.', 'Do que você sente falta, e quem pode sentar-se com você enquanto você o nomeia?', 'Deus, meu coração está quebrantado. Fica perto neste luto. Não peço que me apresses para fora dele.'),
    anger: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Efésios 4:26 diz para irar-se e não pecar. Tiago 1:19 diz para ser pronto para ouvir, tardio para falar e tardio para se irar. A nota não sermoa, não diagnostica e não fala por Deus.', 'O que a ira está protegendo, e o que significaria dizer a verdade sem ferir alguém?', 'Deus, estou irado. Ajuda-me a dizer a verdade, a ser tardio para falar e a não pecar com esta ira.'),
    temptation: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. 1 Coríntios 10:13 diz que a tentação é comum e que Deus dá o escape. Tiago 1:13 diz que Deus não pode ser tentado pelo mal e não tenta ninguém. Isto é um guia de estudo, não uma pretensão de falar por Deus.', 'Que saída já está perto, e quem poderia caminhar com você através dela?', 'Deus, estou sendo puxado. Torna claro o caminho e não me deixes chamar a tentação de tua voz.'),
    doubt: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Marcos 9:24 registra um pai dizendo: Eu creio; ajuda a minha incredulidade. Hebreus 11:1 descreve a fé como a certeza do que se espera. Nestas passagens a dúvida é levada a Deus. Esta nota não resolve cada pergunta de fé e não fala por Deus.', 'Que parte da fé parece frágil agora, e que passagem você pode ler devagar?', 'Deus, eu creio. Ajuda a minha incredulidade. Trago a dúvida em vez de escondê-la.'),
    forgiveness: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Efésios 4:32 chama a ser bondosos e a perdoar como Deus em Cristo nos perdoou. Mateus 6:14 fala de perdoar os outros. Os versículos não apagam a justiça nem a segurança, e esta nota não fala por Deus.', 'Há um dano que você precisa nomear antes de perguntar como o perdão poderia parecer?', 'Deus, o perdão está mais pesado do que posso carregar hoje. Ensina-me com estas palavras e não me deixes fingir que a ferida foi pequena.'),
    purpose: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Efésios 2:10 diz que somos feitura de Cristo Jesus para as boas obras que Deus preparou. Jeremias 29:11 foi dito aos exilados sobre os planos de Deus para aquele povo, não como um slogan privado. Leia-o nesse contexto. Esta nota não fala por Deus.', 'Que boa obra já está diante de você, além de um plano que você gostaria que Deus anunciasse?', 'Deus, quero que minha vida importe. Conserva-me na obra que já me deste, e não me deixes inventar uma mensagem privada.'),
    relationships: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Romanos 12:18 diz que, se possível, vivamos em paz com todos. Colossenses 3:13 fala de suportar e perdoar. Os versículos não exigem permanecer no dano, e esta nota não fala por Deus.', 'Que paz depende de você, e que paz depende da outra pessoa?', 'Deus, este relacionamento dói. Mostra-me a paz que me cabe buscar, e guarda-me onde não estou seguro.'),
    finances: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Filipenses 4:11 fala de aprender a contentar-se. Mateus 6:31 diz para não andarmos ansiosos pelo alimento, pela bebida e pela roupa. Estes versículos não são uma promessa de prosperidade, e esta nota não fala por Deus.', 'Que necessidade é mais urgente, e que ajuda já está disponível ao seu redor?', 'Deus, o dinheiro está curto. Ensina-me contentamento e honestidade, e não me deixes tratar a Escritura como promessa de riqueza.'),
    loneliness: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. O Salmo 25:16 pede que Deus se volte para o desolado. Hebreus 13:5 diz que ele nunca deixará nem abandonará o seu povo. Os versículos não substituem um amigo, e esta nota não fala por Deus.', 'Quem é uma pessoa a quem você poderia se aproximar, mesmo com uma palavra breve?', 'Deus, estou sozinho. Volta-te para mim, e conduz-me também a uma pessoa real.'),
    weariness: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Mateus 11:28 chama os cansados a vir. O Salmo 55:22 diz para lançar o fardo sobre o Senhor. A nota apenas coloca essas passagens lado a lado para estudo.', 'Que fardo você tem carregado sozinho?', 'Deus, estou cansado. Venho como estou. Ensina-me a deixar este fardo contigo.'),
    shame: note('Guia de estudo, não um substituto de pastor, conselheiro, médico ou ajuda de emergência. Romanos 8:1 diz que nenhuma condenação há para os que estão em Cristo Jesus. O Salmo 34:5 diz que os que olharam para o Senhor não ficaram envergonhados. Isto não é um diagnóstico, e esta nota não fala por Deus.', 'Que vergonha precisa de confissão, e que vergonha é um peso que você não deveria carregar sozinho?', 'Deus, sinto-me envergonhado. Trago isso a ti sem fingir que esta nota é o teu veredito.'),
    crisis: note('O Salmo 34:18 diz que o Senhor está perto dos que têm o coração quebrantado. É um versículo guardado, não uma mensagem privada de Deus.', 'Se puder, fale com alguém que esteja com você ou ligue para o número acima antes de tentar resolver isto sozinho.', 'Deus, não estou seguro com isto sozinho. Fica perto e traz uma pessoa para ajudar.'),
  },
}

heart.pt.notes = notePacks.pt

function copyNotesFromEnglish(lang, translator) {
  heart[lang].notes = Object.fromEntries(
    Object.entries(heart.en.notes).map(([id, value]) => [id, translator(id, value)]),
  )
}

const simple = {
  fr: {
    anxiety: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Philippiens 4:6 invite à faire connaître ses demandes à Dieu. 1 Pierre 5:7 dit de se décharger sur lui de tous ses soucis. Ces versets peuvent être lus ensemble. Ils ne diagnostiquent pas une maladie, et cette note ne parle pas au nom de Dieu.', 'Que voudriez-vous mettre en mots en priant, même si les mots restent inachevés ?', 'Dieu, je suis anxieux. J’apporte ce que je peux nommer, et je demande de l’aide pour ce que je ne peux pas. Sois proche.'],
    fear: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Ésaïe 41:10 dit de ne pas craindre, car Dieu est avec son peuple. Le Psaume 23:4 parle de traverser la vallée de l’ombre de la mort sans crainte parce que l’Éternel est présent. C’est un lien d’étude, non une instruction personnelle de Dieu.', 'Quelle peur est devant vous, et quelle part pouvez-vous dire à Dieu simplement ?', 'Dieu, j’ai peur. Reste avec moi dans ce que je ne vois pas encore. Je ne demande pas une voix au-delà de l’Écriture.'],
    grief: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Le Psaume 34:18 dit que l’Éternel est près de ceux qui ont le cœur brisé. Matthieu 5:4 parle de ceux qui pleurent. Le lien est une aide de lecture entre l’Ancien et le Nouveau Testament. Ce n’est pas une promesse inventée au-delà des versets.', 'Que vous manque-t-il, et qui peut s’asseoir avec vous pendant que vous le nommez ?', 'Dieu, mon cœur est brisé. Sois proche dans ce deuil. Je ne te demande pas de me presser d’en sortir.'],
    anger: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Éphésiens 4:26 dit de se mettre en colère et de ne pas pécher. Jacques 1:19 dit d’être prompt à écouter, lent à parler et lent à la colère. La note ne sermonne pas, ne diagnostique pas et ne parle pas au nom de Dieu.', 'Que protège la colère, et que signifierait dire la vérité sans blesser quelqu’un ?', 'Dieu, je suis en colère. Aide-moi à dire la vérité, à être lent à parler et à ne pas pécher avec cette colère.'],
    temptation: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. 1 Corinthiens 10:13 dit que la tentation est commune et que Dieu donne le moyen d’en sortir. Jacques 1:13 dit que Dieu ne peut être tenté par le mal et qu’il ne tente personne. C’est un repère d’étude, non une prétention à parler au nom de Dieu.', 'Quelle issue est déjà proche, et qui pourrait marcher avec vous à travers elle ?', 'Dieu, je suis tiré. Rends le chemin clair, et garde-moi d’appeler la tentation ta voix.'],
    doubt: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Marc 9:24 rapporte un père qui dit : Je crois ; viens au secours de mon incrédulité. Hébreux 11:1 décrit la foi comme une ferme assurance des choses qu’on espère. Dans ces passages, le doute est apporté à Dieu. Cette note ne règle pas chaque question de foi et ne parle pas au nom de Dieu.', 'Quelle part de la foi semble mince en ce moment, et quel passage pouvez-vous lire lentement ?', 'Dieu, je crois. Viens au secours de mon incrédulité. J’apporte le doute au lieu de le cacher.'],
    forgiveness: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Éphésiens 4:32 appelle à être bons et à pardonner comme Dieu en Christ a pardonné. Matthieu 6:14 parle de pardonner aux autres. Les versets n’effacent ni la justice ni la sécurité, et cette note ne parle pas au nom de Dieu.', 'Y a-t-il un mal que vous devez nommer avant de demander à quoi le pardon pourrait ressembler ?', 'Dieu, le pardon est plus lourd que je ne peux porter aujourd’hui. Enseigne-moi par ces paroles, et ne me laisse pas prétendre que la blessure était petite.'],
    purpose: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Éphésiens 2:10 dit que nous sommes l’ouvrage de Jésus-Christ pour les bonnes œuvres que Dieu a préparées. Jérémie 29:11 a été dit aux exilés au sujet des projets de Dieu pour ce peuple, non comme un slogan privé. Lisez-le dans ce cadre. Cette note ne parle pas au nom de Dieu.', 'Quelle bonne œuvre est déjà devant vous, en dehors d’un plan que vous aimeriez que Dieu annonce ?', 'Dieu, je veux que ma vie compte. Garde-moi dans l’œuvre que tu as déjà donnée, et garde-moi d’inventer un message privé.'],
    relationships: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Romains 12:18 dit, s’il est possible, de vivre en paix avec tous. Colossiens 3:13 parle de supporter et de pardonner. Les versets n’exigent pas de rester dans le mal, et cette note ne parle pas au nom de Dieu.', 'Quelle paix dépend de vous, et quelle paix dépend de l’autre personne ?', 'Dieu, cette relation fait mal. Montre-moi la paix que je dois chercher, et garde-moi là où je ne suis pas en sécurité.'],
    finances: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Philippiens 4:11 parle d’apprendre à se contenter. Matthieu 6:31 dit de ne pas s’inquiéter pour la nourriture, la boisson et le vêtement. Ces versets ne sont pas une promesse de prospérité, et cette note ne parle pas au nom de Dieu.', 'Quel besoin est le plus pressant, et quelle aide est déjà disponible autour de vous ?', 'Dieu, l’argent est serré. Enseigne-moi le contentement et l’honnêteté, et garde-moi de traiter l’Écriture comme une promesse de richesse.'],
    loneliness: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Le Psaume 25:16 demande à Dieu de se tourner vers celui qui est désolé. Hébreux 13:5 dit qu’il ne délaissera jamais son peuple. Les versets ne remplacent pas un ami, et cette note ne parle pas au nom de Dieu.', 'Quelle est une personne vers qui vous pourriez vous tourner, même avec un mot bref ?', 'Dieu, je suis seul. Tourne-toi vers moi, et conduis-moi aussi vers une personne réelle.'],
    weariness: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Matthieu 11:28 appelle les fatigués à venir. Le Psaume 55:22 dit de se décharger de son fardeau sur l’Éternel. La note place seulement ces passages côte à côte pour l’étude.', 'Quel fardeau portez-vous seul ?', 'Dieu, je suis fatigué. Je viens tel que je suis. Enseigne-moi à déposer ce fardeau avec toi.'],
    shame: ['Repère d’étude, non un substitut à un pasteur, un conseiller, un médecin ou une aide d’urgence. Romains 8:1 dit qu’il n’y a aucune condamnation pour ceux qui sont en Jésus-Christ. Le Psaume 34:5 dit que ceux qui ont regardé vers l’Éternel n’ont pas été confus. Ce n’est pas un diagnostic, et cette note ne parle pas au nom de Dieu.', 'Quelle honte a besoin d’être confessée, et quelle honte est un poids que vous n’étiez pas destiné à porter seul ?', 'Dieu, j’ai honte. Je te l’apporte sans prétendre que cette note est ton verdict.'],
    crisis: ['Le Psaume 34:18 dit que l’Éternel est près de ceux qui ont le cœur brisé. C’est un verset conservé, non un message privé de Dieu.', 'Si vous le pouvez, parlez à quelqu’un qui est avec vous ou appelez le numéro ci-dessus avant d’essayer de régler cela seul.', 'Dieu, je ne suis pas en sécurité seul avec cela. Sois proche, et amène une personne pour aider.'],
  },
}

for (const [id, parts] of Object.entries(simple.fr)) {
  heart.fr.notes[id] = note(parts[0], parts[1], parts[2])
}

for (const lang of ['de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']) {
  heart[lang].notes = remainingHeartNotes[lang]
}

for (const lang of LANGS) {
  const path = `src/locales/${lang}.json`
  const current = JSON.parse(readFileSync(path, 'utf8'))
  const next = deepMerge(current, {
    ...(uiFixes[lang] || {}),
    heart: heart[lang] || heart.en,
  })
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`)
  JSON.parse(readFileSync(path, 'utf8'))
  console.log(`updated ${lang}`)
}
