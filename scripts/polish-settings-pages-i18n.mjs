import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const langs = ['es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']

const leftovers = {
  es: { legal: 'Aviso legal', founderTitle: 'Founder', membershipTitle: 'Membresía', sizeLargest: 'Más grande', saveAppearance: 'Guardar apariencia' },
  pt: { founderTitle: 'Founder', offlineDownload: 'Baixar', membershipTitle: 'Assinatura' },
  fr: { sizeStandard: 'Standard', suggestion: 'Suggestion', message: 'Message', supporter: 'Soutien', founderTitle: 'Founder', membershipTitle: 'Abonnement' },
  de: { sizeStandard: 'Standard', block: 'Blockieren', legal: 'Rechtliches', founderTitle: 'Founder', appearanceTitle: 'Darstellung und Bedienungshilfen', saveAppearance: 'Darstellung speichern' },
  tl: { email: 'Email', password: 'Password', membershipTitle: 'Membership', helpTitle: 'Help Center', feedbackTitle: 'Feedback', legal: 'Legal', founderTitle: 'Founder', appearanceTitle: 'Hitsura at accessibility' },
  ko: { founderTitle: 'Founder', membershipTitle: '멤버십', appearanceTitle: '화면 및 접근성' },
  hi: { founderTitle: 'Founder', appearanceTitle: 'दिखावट और पहुँच', saveAppearance: 'दिखावट सहेजें' },
  it: { password: 'Password', sizeStandard: 'Standard', feedbackTitle: 'Feedback', founderTitle: 'Founder', membershipTitle: 'Abbonamento', accountTitle: 'Account e sicurezza' },
  ru: { founderTitle: 'Founder', membershipTitle: 'Подписка', appearanceTitle: 'Оформление и доступность' },
  ro: { sizeStandard: 'Standard', feedbackTitle: 'Feedback', legal: 'Legal', founderTitle: 'Founder', membershipTitle: 'Abonament' },
  zh: { founderTitle: 'Founder', membershipTitle: '会员', appearanceTitle: '外观与无障碍' },
}

for (const lang of langs) {
  const file = path.join(root, `${lang}.json`)
  const bundle = JSON.parse(readFileSync(file, 'utf8'))
  const hub = bundle.settings?.hub || {}
  const pages = bundle.settings.pages
  pages.accountTitle = hub.accountSecurity || pages.accountTitle
  pages.membershipTitle = leftovers[lang].membershipTitle || hub.membership || pages.membershipTitle
  pages.privacyTitle = hub.privacy || pages.privacyTitle
  pages.appearanceTitle = leftovers[lang].appearanceTitle || hub.appearance || pages.appearanceTitle
  pages.bibleTitle = hub.bible || pages.bibleTitle
  pages.notificationsTitle = hub.notifications || pages.notificationsTitle
  pages.profileTitle = bundle.settings.publicProfile || pages.profileTitle
  pages.blockedTitle = hub.blocked || pages.blockedTitle
  pages.helpTitle = hub.help || pages.helpTitle
  pages.feedbackTitle = leftovers[lang].feedbackTitle || hub.feedback || pages.feedbackTitle
  pages.aboutTitle = hub.about || pages.aboutTitle
  Object.assign(pages, leftovers[lang])
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`)
  console.log(`polished ${lang}`)
}
