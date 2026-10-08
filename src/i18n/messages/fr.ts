// French. Typed against en.ts: a missing or extra key fails the typecheck.
// Shared with the server: keep it free of React Native imports.

import type { CareType } from "@/server/care/types";
import { frenchCount } from "../plural";
import { isWalk, type Messages } from "./en";

const WEEKDAYS_SHORT = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const WEEKDAYS_LONG = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS_SHORT = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];
const MONTHS_LONG = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const ONE_DAY = 24 * 60;

/** French writes 24-hour time: 18:30 → "18:30". */
function time(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** "22 sept.", or "22 sept. 2025" with the year. */
function dayMonth(date: Date, withYear = false): string {
  const label = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return withYear ? `${label} ${date.getFullYear()}` : label;
}

/** 15 → "15 min", 60 → "1 heure", 90 → "1 h 30", 1440 → "1 jour". */
function leadTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % ONE_DAY === 0) return frenchCount(minutes / ONE_DAY, "# jour", "# jours");
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return frenchCount(hours, "# heure", "# heures");
  return `${hours} h ${String(rest).padStart(2, "0")}`;
}

/** "de Max", but "d'Oscar": "de" elides before a vowel or a silent h. */
function de(name: string): string {
  return /^[aeiouyhàâäéèêëîïôöûüœ]/i.test(name) ? `d'${name}` : `de ${name}`;
}

/** French decimals take a comma: "12.5" → "12,5". */
function decimal(value: string): string {
  return value.replace(".", ",");
}

const CARE_TYPES: Record<CareType, string> = {
  feeding: "Repas",
  medication: "Médicament",
  exercise: "Exercice",
  grooming: "Toilettage",
  appointment: "Rendez-vous",
  custom: "Autre",
};

export const fr: Messages = {
  languageName: "Français",

  common: {
    loading: "Chargement…",
    cancel: "Annuler",
    save: "Enregistrer",
    done: "Terminé",
    clear: "Effacer",
    delete: "Supprimer",
    back: "Retour",
    goBack: "Revenir en arrière",
    moreOptions: "Plus d'options",
    next: "Suivant",
    close: "Fermer",
    continue: "Continuer",
    retry: "Réessayer",
    tryAgain: "Réessayer",
    skipForNow: "Passer pour l'instant",
    error: "Erreur",
    somethingWentWrong: "Un problème est survenu",
    pleaseTryAgain: "Un problème est survenu. Veuillez réessayer.",
    checkConnection: "Vérifiez votre connexion et réessayez.",
    couldntSave: "Enregistrement impossible",
    notSet: "Non renseigné",
    comingSoon: "Bientôt",
    withComingSoon: (label: string) => `${label}, bientôt disponible`,
    selectDate: "Choisir une date",
    selectTime: "Choisir une heure",
    yourPet: "votre animal",
    nameRequired: "Nom requis",
    giveYourPetAName: "Veuillez donner un nom à votre animal.",
    kg: "kg",
    weight: (kg: string) => `${decimal(kg)} kg`,
    labelValue: (label: string, value: string) => `${label}, ${value}`,
    hours24: "24 h",
    petLimitTitle: "Limite d'animaux atteinte",
    petLimitBody: (limit: number) =>
      `Vous avez atteint la limite de ${limit} animaux de l'offre gratuite.`,
  },

  dates: {
    weekdaysShort: WEEKDAYS_SHORT,
    weekdaysLong: WEEKDAYS_LONG,
    weekdaysNarrow: ["D", "L", "M", "M", "J", "V", "S"],
    monthsLong: MONTHS_LONG,
    today: "Aujourd'hui",
    tomorrow: "Demain",
    yesterday: "Hier",
    time,
    dayMonth,
    weekdayDay: (weekday: string, day: number) => `${weekday} ${day}`,
    weekdayDayMonth: (date: Date, withYear = false) =>
      `${WEEKDAYS_SHORT[date.getDay()]} ${dayMonth(date, withYear)}`,
    monthYear: (month: number, year: number) => `${MONTHS_LONG[month]} ${year}`,
    weekdayList: (days: number[]) => days.map((d) => WEEKDAYS_SHORT[d]).join(", "),
    range: (from: string, to: string) => `${from} – ${to}`,
    daysAgo: (days: number) => {
      if (days === 1) return "Hier";
      if (days < 14) return `Il y a ${days} jours`;
      if (days < 60) return `Il y a ${Math.floor(days / 7)} semaines`;
      if (days < 365) return `Il y a ${Math.floor(days / 30)} mois`;
      return frenchCount(Math.floor(days / 365), "Il y a # an", "Il y a # ans");
    },
    leadTime,
    leadTimeBefore: (minutes: number) => `${leadTime(minutes)} avant`,
    pickerLocale: "fr_FR",
  },

  tabs: {
    home: "Accueil",
    assistant: "Assistant",
    history: "Historique",
  },

  auth: {
    logo: "Logo Petto",
    tagline: "Votre nouvel allié\nintelligent pour votre animal",
    continueWithEmail: "Continuer avec l'e-mail",
    continueWithGoogle: "Continuer avec Google",
    continueWithApple: "Continuer avec Apple",
    termsPrefix: "En continuant, vous acceptez nos\n",
    terms: "Conditions d'utilisation",
    and: " et notre ",
    privacy: "Politique de confidentialité",
    termsSuffix: ".",
  },

  emailAuth: {
    brandLine: "Prendre soin. Partager. Se retrouver.",
    signInTitle: "Bon retour",
    signInSubtitle: "Connectez-vous pour continuer à prendre soin de votre animal.",
    signUpTitle: "Créez votre compte",
    signUpSubtitle: "Rejoignez PETTO et offrez le meilleur à vos animaux.",
    identifier: "E-mail ou nom d'utilisateur",
    email: "Adresse e-mail",
    username: "Nom d'utilisateur",
    usernameHint: "Affiché sur votre profil. Vous pouvez aussi l'utiliser pour vous connecter.",
    password: "Mot de passe",
    newPasswordPlaceholder: (n: number) => frenchCount(n, "Au moins # caractère", "Au moins # caractères"),
    confirmPassword: "Confirmez le mot de passe",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    signIn: "Se connecter",
    createAccount: "Créer mon compte",
    or: "ou",
    noAccount: "Nouveau sur PETTO ?",
    createOne: "Créer un compte",
    haveAccount: "Vous avez déjà un compte ?",
    signInInstead: "Se connecter",
    checkEmailTitle: "Consultez vos e-mails",
    codeSentToLabel: "Nous avons envoyé un code à 6 chiffres à",
    codeSentToYourEmail: "Nous avons envoyé un code à 6 chiffres à votre adresse e-mail.",
    newDeviceHint:
      "Vous vous connectez depuis un nouvel appareil : nous devons vérifier qu'il s'agit bien de vous.",
    enterCode: "Saisissez le code",
    code: "Code de vérification",
    didntReceive: "Vous n'avez pas reçu le code ?",
    resendIn: (time: string) => `Renvoyer le code dans ${time}`,
    resendCode: "Renvoyer le code",
    codeResent: "Un nouveau code est en route.",
    backToSignIn: "Retour à la connexion",
  },

  authErrors: {
    identifierRequired: "Saisissez votre e-mail ou votre nom d'utilisateur.",
    emailRequired: "Saisissez votre adresse e-mail.",
    usernameRequired: "Choisissez un nom d'utilisateur.",
    passwordRequired: "Saisissez votre mot de passe.",
    passwordTooShort: (n: number) =>
      frenchCount(n, "Utilisez au moins # caractère.", "Utilisez au moins # caractères."),
    passwordsDontMatch: "Les mots de passe ne correspondent pas.",
    codeRequired: "Saisissez le code à 6 chiffres.",
    accountNotFound: "Aucun compte ne correspond à cet e-mail ou à ce nom d'utilisateur.",
    wrongPassword: "Ce mot de passe est incorrect.",
    emailTaken: "Cet e-mail est déjà utilisé par un compte PETTO.",
    usernameTaken: "Ce nom d'utilisateur est déjà pris. Essayez-en un autre.",
    invalidEmail: "Saisissez une adresse e-mail valide.",
    invalidValue: "Vérifiez votre saisie et réessayez.",
    invalidUsernameCharacters:
      "Le nom d'utilisateur ne peut contenir que des lettres (a–z), des chiffres, - et _.",
    invalidUsernameLength: "Ce nom d'utilisateur est trop court ou trop long.",
    pwnedPassword:
      "Ce mot de passe figure dans une fuite de données. Choisissez-en un autre.",
    weakPassword: "Ce mot de passe est trop facile à deviner. Choisissez-en un plus sûr.",
    wrongCode: "Ce code est incorrect. Vérifiez-le et réessayez.",
    codeExpired: "Ce code a expiré. Demandez-en un nouveau.",
    tooManyAttempts: "Trop de tentatives. Patientez un instant, puis réessayez.",
    useSocial: "Ce compte se connecte avec Google ou Apple. Utilisez plutôt ce bouton.",
  },

  forgotPassword: {
    link: "Mot de passe oublié ?",
    title: "Mot de passe oublié ?",
    subtitle:
      "Saisissez votre e-mail ou votre nom d'utilisateur : nous vous enverrons un code pour le réinitialiser.",
    sendCode: "Envoyer le code",
    codeNote: "Saisissez-le pour choisir un nouveau mot de passe.",
    newTitle: "Créez un nouveau mot de passe",
    newSubtitle:
      "Choisissez un nouveau mot de passe pour votre compte. Vous serez connecté juste après.",
    save: "Enregistrer et me connecter",
  },

  changePassword: {
    row: "Mot de passe",
    change: "Modifier",
    title: "Modifier le mot de passe",
    subtitle: "Protégez votre compte",
    currentTitle: "Votre mot de passe actuel",
    current: "Mot de passe actuel",
    currentPlaceholder: "Votre mot de passe actuel",
    newTitle: "Votre nouveau mot de passe",
    new: "Nouveau mot de passe",
    confirm: "Confirmez le nouveau mot de passe",
    confirmPlaceholder: "Saisissez à nouveau le nouveau mot de passe",
    sameAsCurrent: "Choisissez un mot de passe différent de l'actuel.",
    otherDevicesHint: "Vous restez connecté ici. Vos autres appareils seront déconnectés.",
    confirmNote:
      "Pour protéger votre compte, nous devons vérifier qu'il s'agit bien de vous avant de modifier votre mot de passe.",
    save: "Modifier le mot de passe",
    changedTitle: "Mot de passe modifié",
    changedBody: "Utilisez votre nouveau mot de passe lors de votre prochaine connexion.",
  },

  onboarding: {
    steps: {
      welcome: {
        title: "Le compagnon du quotidien pour les soins de votre animal",
        subtitle: "Soins, rappels, historique et une IA utile, réunis en un seul endroit.",
        button: "Découvrir PETTO",
      },
      dailyCare: {
        title: "Sachez ce dont votre animal a besoin aujourd'hui",
        subtitle: "Voyez les soins du jour d'un coup d'œil et ne manquez aucun moment important.",
        button: "Suivant",
      },
      reminders: {
        title: "Ne manquez plus les moments importants",
        subtitle: "Créez des rappels ponctuels ou récurrents adaptés à votre routine.",
        button: "Suivant",
      },
      aiHistory: {
        title: "Comprenez votre animal avec PETTO AI",
        subtitle:
          "Posez vos questions sur ses routines, ses soins du jour et son activité récente : PETTO connaît déjà son profil.",
        button: "Suivant",
      },
      ready: {
        title: "Prendre soin. Partager. Créer du lien.",
        subtitle: "Tout est prêt pour intégrer PETTO au quotidien de votre animal.",
        button: "C'est parti",
      },
    },
    skip: "Passer",
    skipLabel: "Passer l'introduction",
  },

  home: {
    settingUpAccount: "Configuration de votre compte",
    settingUpBody: "Cela ne prend généralement qu'un instant.",
    openMenu: "Ouvrir le menu",
    switchPet: (current: string) => `Changer d'animal, actuel : ${current}`,
    notifications: "Notifications",
    notificationsUnread: "Notifications, non lues",
    from: "Du",
    to: "Au",
    clearRange: "Effacer la période",
    backToToday: "Revenir à aujourd'hui",
    openCalendar: "Ouvrir le calendrier",
    calendar: "Calendrier",
    filterBy: (label: string) => `Filtrer : ${label}`,
    clearFilters: "Effacer tous les filtres",
    clear: "Effacer",
    nothingPlanned: "Rien de prévu pour l'instant",
    addFirstActivity: (pet: string) => `Ajoutez la première activité de soin pour ${pet}.`,
    quickAdd: {
      feeding: "Repas",
      walk: "Promenade",
      medication: "Médicament",
      vetVisit: "Visite véto",
    },
    addPreset: (label: string) => `Ajouter : ${label}`,
    overdue: "En retard",
    doneCount: (done: number, total: number) => `Terminé : ${done} sur ${total}`,
    allDoneToday: "Tout est fait pour aujourd'hui !",
    noActivitiesThisDay: "Aucune activité ce jour-là",
    periods: {
      morning: "Matin",
      afternoon: "Après-midi",
      evening: "Soir",
    },
    addCareActivity: "Ajouter une activité",
    yourPets: "Vos animaux",
    chooseWho: "Choisissez de qui vous vous occupez",
    selectPet: (name: string) => `Choisir ${name}`,
    addNewPet: "Ajouter un animal",
    noReminder: "Sans rappel",
    headsUpBefore: (lead: string) => `Rappel anticipé ${lead}`,
    complete: "Terminer",
    completeHint: "Marquer comme fait",
    skip: "Passer",
    skipHint: "Passer pour cette fois",
    edit: "Modifier",
    editHint: "Changer l'heure ou le rappel, ou la supprimer",
    swipeDone: "Fait",
    swipeSkip: "Passer",
    swipeEdit: "Modifier",
    pastDay: (ago: string) => `Jour passé · ${ago}`,
    pastDayLabel: (date: string, ago: string) => `Jour passé affiché, ${date}, ${ago}`,
    pastDayHint: "Ouvre le calendrier pour choisir un autre jour",
    minutesLate: (minutes: number) => `${minutes} min de retard`,
    hoursLate: (hours: number) => `${hours} h de retard`,
    failedComplete: "Impossible de terminer l'activité. Veuillez réessayer.",
    failedSkip: "Impossible de passer l'activité. Veuillez réessayer.",
    failedDelete: "Impossible de supprimer l'activité. Veuillez réessayer.",
  },

  history: {
    title: "Historique",
    openCalendar: "Ouvrir le calendrier",
    calendar: "Calendrier",
    showingRange: (range: string) => `Affichage : ${range}. Afficher tout l'historique`,
    nothingLogged: "Rien d'enregistré",
    nothingOn: (day: string) => `Aucune activité terminée ou passée le ${day}.`,
    nothingBetween: (from: string, to: string) =>
      `Aucune activité terminée ou passée du ${from} au ${to}.`,
    showAll: "Afficher tout l'historique",
    noHistory: "Pas encore d'historique",
    noHistoryBody: "Les activités de soin terminées ou passées\napparaîtront ici.",
  },

  assistant: {
    title: (name: string) => `Une question sur ${name} ?`,
    messagePlaceholder: "Écrivez un message…",
    send: "Envoyer",
    disclaimer: "PETTO n'est pas vétérinaire.",
    addReminder: "Ajouter un rappel",
    atTimes: (when: string, times: string[]) =>
      `${when} à ${times.length > 1 ? `${times.slice(0, -1).join(", ")} et ${times[times.length - 1]}` : times[0]}`,
    addToCare: (name: string) => `Ajouter aux soins ${de(name)}`,
    added: (name: string) => `Ajouté aux soins ${de(name)}`,
    addAll: (n: number) => `Tout ajouter (${n})`,
    addFailed: "Impossible d'ajouter cette activité. Veuillez réessayer.",
    dismiss: "Ignorer",
    typing: "PETTO écrit",
    jumpToReply: "PETTO répond. Aller au dernier message",
    replyFailed: "Désolé, je n'ai pas pu répondre pour le moment.",
    sendFailed: "Votre message n'a pas pu être envoyé. Vérifiez votre connexion et réessayez.",
    loadFailed: "Impossible de charger la conversation.",
    welcome: (name: string) =>
      `Bonjour ! Je suis l'assistant PETTO. Posez-moi vos questions sur la santé, l'alimentation ou le comportement ${de(name)}, ou demandez-moi de créer un rappel.`,
    // The owner writes to the assistant as they would to a friend, so "tu" here.
    starters: (name: string) => [
      `Rappelle-moi de donner son comprimé à ${name} à 21 h`,
      `Que doit manger ${name} chaque jour ?`,
      `Combien d'exercice faut-il à ${name} ?`,
    ],
    limitReachedTitle: "C'est tout pour aujourd'hui",
    limitReachedBody: "Vous avez utilisé tous vos messages à l'assistant pour aujourd'hui. Vous pourrez en envoyer d'autres demain.",
    limitNote: "Plus de messages pour aujourd'hui. À demain !",
    attachPhoto: "Ajouter une photo",
    removePhoto: "Retirer la photo",
    photoHint: "Montrez à l'assistant ce dont vous parlez",
    sentPhoto: "Photo envoyée",
    speak: "Dicter votre message",
    voiceTitle: "Demander à voix haute",
    voiceSubtitle: (name: string) => `Posez votre question sur ${name}.`,
    voiceExample: (name: string) => `« Combien de repas par jour pour ${name} ? »`,
    clearChat: "Effacer la conversation",
    scrollToTop: "Revenir en haut",
    clearChatTitle: "Effacer cette conversation ?",
    clearChatBody: (name: string) =>
      `Vos messages au sujet ${de(name)} seront supprimés. Les activités ajoutées restent dans les soins ${de(name)}.`,
  },

  notifications: {
    title: "Notifications",
    unreadCount: (n: number) => frenchCount(n, "# non lue", "# non lues"),
    allRead: "Tout est lu",
    caughtUp: "Tout est à jour",
    caughtUpBody: "Les rappels de soins de vos animaux apparaîtront ici.",
    clearAll: "Tout effacer",
    readAll: "Tout lire",
    read: "Lu",
    unread: "Non lu",
    clear: "Effacer",
    clearAllTitle: "Effacer toutes les notifications ?",
    clearAllBody: "Tout votre historique de notifications sera supprimé.",
    updateFailed: "Impossible de mettre à jour la notification. Veuillez réessayer.",
    clearFailed: "Impossible d'effacer la notification. Veuillez réessayer.",
    readAllFailed: "Impossible de marquer vos notifications comme lues. Veuillez réessayer.",
    clearAllFailed: "Impossible d'effacer vos notifications. Veuillez réessayer.",
    rowLabel: (unread: boolean, headsUp: boolean, title: string, body: string) =>
      `${unread ? "Non lue. " : ""}${headsUp ? "Rappel anticipé. " : ""}${title}. ${body}`,
  },

  profile: {
    title: "Compte",
    petParent: "Parent d'animal",
    freePlan: "Offre gratuite",
    today: "Aujourd'hui",
    billingSection: "Abonnement et facturation",
    subscription: "Abonnement",
    free: "Gratuit",
    billingHistory: "Historique de facturation",
    noPayments: "Aucun paiement",
    accountSection: "Compte",
    name: "Nom",
    addName: "Ajouter votre nom",
    username: "Nom d'utilisateur",
    signedInWith: "Connexion via",
    email: "E-mail",
    memberSince: "Membre depuis",
    signOut: "Se déconnecter",
    signOutConfirm: "Voulez-vous vraiment vous déconnecter ?",
    deleteAccount: "Supprimer le compte",
    deleteTitle: "Supprimer le compte ?",
    deleteBody:
      "Votre compte, tous vos animaux et toutes les données associées seront définitivement supprimés. Cette action est irréversible.",
    deleteConfirm: "Supprimer mon compte",
    sureTitle: "Dernière confirmation",
    sureBody: "Cette action est définitive et ne peut pas être annulée.",
    sureConfirm: "Oui, tout supprimer",
    assistantMessages: "Messages à l'assistant",
    allowanceResets: "Votre quota se renouvelle chaque jour",
    usedToday: "Messages à l'assistant utilisés aujourd'hui",
    messagesLeft: (n: number) =>
      frenchCount(n, "# message restant aujourd'hui", "# messages restants aujourd'hui"),
    openAssistant: "Ouvrir l'assistant",
    askAssistant: "Demander à l'assistant",
  },

  settings: {
    title: "Paramètres",
    appearance: "Apparence",
    system: "Système",
    light: "Clair",
    dark: "Sombre",
    appearanceLabel: (label: string) => `Apparence : ${label}`,
    followsDevice: (dark: boolean) =>
      `Suit votre appareil, actuellement en mode ${dark ? "sombre" : "clair"}.`,
    staysFixed: (dark: boolean) =>
      `PETTO reste en mode ${dark ? "sombre" : "clair"}, quel que soit le réglage de votre appareil.`,
    language: "Langue",
    languageHint: "PETTO s'adresse à vous dans votre langue : écrans, rappels et suggestions.",
    restartTitle: "Redémarrer PETTO ?",
    restartBody: "PETTO redémarre pour passer au français, qui se lit de gauche à droite.",
    restart: "Redémarrer",
    preferences: "Préférences",
    units: "Unités",
    about: "À propos",
    version: "Version",
  },

  menu: {
    title: "Menu",
    close: "Fermer le menu",
    account: "Compte",
    openProfile: "Ouvrir votre profil",
    yourProfile: "Votre profil",
    sections: {
      petCare: "Soins",
      app: "Application",
      getHelp: "Obtenir de l'aide",
    },
    myPets: "Mes animaux",
    healthRecords: "Dossiers de santé",
    healthRecordsHint: "Dossiers et historique de soins",
    notifications: "Notifications",
    settings: "Paramètres",
    settingsHint: "Apparence, unités, langue",
    reportIssue: "Signaler un problème",
    helpCenter: "Centre d'aide",
    privacyCenter: "Centre de confidentialité",
    contactUs: "Nous contacter",
    rate: "Noter Petto",
    rateUnavailableTitle: "Pas encore disponible",
    rateUnavailableMessage: "Petto n'est pas encore disponible sur le store. Vous pourrez le noter ici dès sa sortie.",
    about: "À propos",
    aboutHint: "Conditions, confidentialité et version",
    unreadLabel: (label: string, count: string) => `${label}, ${count} non lues`,
    signOut: "Se déconnecter",
    signOutConfirm: "Voulez-vous vraiment vous déconnecter ?",
    activePet: "Animal actif",
    activePetLabel: (details: string) => `Animal actif, ${details}`,
    showOtherPets: "Affiche vos autres animaux pour en changer",
    switch: "Changer",
    switchTo: (name: string) => `Passer à ${name}`,
  },

  reportIssue: {
    title: "Signaler un problème",
    subtitle: "Aidez-nous à améliorer Petto",
    kind: "De quoi s'agit-il ?",
    kinds: {
      bug: "Bug",
      display: "Affichage",
      idea: "Idée",
      other: "Autre",
    },
    whatHappened: "Que s'est-il passé ?",
    whatHappenedHint: "Ce que vous faisiez, et ce qui n'a pas marché",
    placeholder: "ex. Le rappel de promenade n'est pas arrivé ce matin…",
    screenshot: "Capture d'écran",
    screenshotHint: "Facultative, mais très utile",
    addScreenshot: "Joindre une capture d'écran",
    addScreenshotHint: "Choisissez-la dans vos photos",
    removeScreenshot: "Retirer la capture d'écran",
    screenshotFailed: "Impossible de joindre cette image",
    privacyTip:
      "La version de l'app, votre appareil et vos dernières actions dans l'app sont joints à votre signalement, pour nous aider à trouver le problème.",
    send: "Envoyer",
    messageRequired: "Dites-nous ce qui s'est passé",
    messageRequiredBody: "Décrivez le problème en quelques mots avant d'envoyer.",
    sentTitle: "Merci de nous l'avoir signalé",
    sentBody: "Votre signalement a été envoyé. Nous allons nous en occuper.",
  },

  about: {
    title: "À propos",
    aboutPetto: "À propos de PETTO et de son équipe",
    termsOfUse: "Conditions d'utilisation",
    privacyPolicy: "Politique de confidentialité",
    appFor: (app: string, platform: string) => `${app} pour ${platform}`,
    version: (version: string, build: string | null) => (build ? `${version} (${build})` : version),
    versionLabel: (version: string, build: string | null) =>
      build ? `Version ${version}, build ${build}` : `Version ${version}`,
  },

  privacyCenter: {
    title: "Confidentialité",
    introTitle: "Votre vie privée sur PETTO",
    introBody:
      "Ce que PETTO conserve sur vous et vos animaux, et comment le contrôler. Nous ne vendons pas vos informations et ne les utilisons pas pour de la publicité.",
    whatWeKeep: "Ce que nous conservons",
    keepAccount: "Votre compte",
    keepAccountBody:
      "Votre e-mail et votre nom d'utilisateur, ou votre nom, votre e-mail et votre photo issus d'Apple ou de Google. Votre mot de passe reste chez notre prestataire de connexion, jamais sur les serveurs de PETTO.",
    keepPets: "Vos animaux",
    keepPetsBody:
      "Leurs profils et leurs photos, et la façon dont vous les avez décrits : par écrit, à voix haute ou en photo.",
    keepCare: "Leurs soins",
    keepCareBody: "Les activités, les rappels, et ce qui a été fait, ignoré ou manqué.",
    keepChats: "Conversations avec l'assistant",
    keepChatsBody:
      "Vos messages et photos envoyés à l'assistant, et ses réponses, jusqu'à ce que vous les effaciez.",
    keepDevice: "Votre téléphone",
    keepDeviceBody:
      "Un identifiant de notification, le modèle du téléphone, votre fuseau horaire et votre langue, pour que les rappels arrivent à l'heure.",
    keepDiagnostics: "Diagnostics",
    keepDiagnosticsBody:
      "Des rapports d'erreur, pour corriger les problèmes. Certaines sessions sont enregistrées, avec tous les textes et images masqués.",
    aiSection: "IA de PETTO",
    aiTitle: "Ce que l'IA fait de ce que vous partagez",
    aiBody:
      "Les descriptions de vos animaux, les photos que vous lui montrez et vos messages à l'assistant sont envoyés à Anthropic (Claude), avec le profil et le programme de votre animal. Anthropic ne peut pas entraîner ses modèles dessus.",
    aiVoice: "Votre voix",
    aiVoiceBody:
      "Votre téléphone transforme vos paroles en texte. PETTO ne reçoit que le texte, jamais l'enregistrement.",
    aiTip:
      "Ne partagez que ce qui concerne votre animal : inutile d'ajouter des informations personnelles.",
    controls: "Vos contrôles",
    controlName: "Votre nom",
    controlNameHint: "Modifiez-le dans votre Compte",
    controlPets: "Animaux et photos",
    controlPetsHint: "Modifiez ou supprimez un animal, ou changez sa photo",
    controlChats: "Conversations avec l'assistant",
    controlChatsHint: "Effacez une conversation depuis le menu du chat",
    controlNotifications: "Historique des notifications",
    controlNotificationsHint: "Effacez les notifications reçues",
    controlPermissions: "Autorisations du téléphone",
    controlPermissionsHint: "Accès aux notifications, à l'appareil photo, aux photos et au micro",
    controlDelete: "Supprimer le compte",
    controlDeleteHint:
      "Supprime votre compte, les informations de vos animaux et vos conversations",
    requests: "Nous écrire",
    requestsBody:
      "Écrivez-nous pour obtenir une copie de vos informations, les corriger ou les supprimer (photos comprises), ou vous opposer à leur utilisation. Nous répondons sous 30 jours.",
    sendRequest: "Envoyer une demande",
    requestSubject: "PETTO : demande de confidentialité",
    noMailTitle: "Aucune application de messagerie",
    noMailBody: (email: string) => `Écrivez-nous à ${email}.`,
    readMore: "En savoir plus",
  },

  pets: {
    title: "Mes animaux",
    count: (n: number) => frenchCount(n, "# animal", "# animaux"),
    loadFailed: "Impossible de charger vos animaux",
    noPets: "Aucun animal pour l'instant",
    noPetsBody: "Ajoutez votre premier animal et PETTO créera une routine de soins sur mesure.",
    addPet: "Ajouter un animal",
    addNewPet: "Ajouter un animal",
    addNewPetBody: "Chaque animal a sa propre routine de soins et ses rappels.",
    cardView: "Vue en cartes",
    listView: "Vue en liste",
    deleteFailedTitle: "Suppression impossible",
    deleteFailedBody: (name: string) => `${name} est toujours là. Veuillez réessayer.`,
    deleteTitle: (name: string) => `Supprimer ${name} ?`,
    deleteBody: (name: string) =>
      `Le profil, les activités de soin et les rappels ${de(name)} seront supprimés. Cette action est irréversible.`,
    active: "Actif",
    activePet: "animal actif",
    makeActive: "Activer",
    showOnHome: (name: string) => `Afficher ${name} sur l'accueil`,
    opensProfile: "Ouvre son profil complet",
    bringsToFront: "L'amène au premier plan",
    bringsItToFront: "L'amène au premier plan",
    age: "Âge",
    weight: "Poids",
    sex: "Sexe",
    about: (name: string) => `À propos ${de(name)}`,
    deletePet: (name: string) => `Supprimer ${name}`,
    editProfile: "Modifier le profil",
    editPetProfile: (name: string) => `Modifier le profil ${de(name)}`,
    profileTitle: "Profil de l'animal",
    summarizedBy: "Résumé par PETTO",
    details: "Détails",
    detailsHint: "L'essentiel en un coup d'œil",
    type: "Type",
    breed: "Race",
    birthday: "Date de naissance",
    activityLevel: "Niveau d'activité",
    healthDiet: "Santé et alimentation",
    healthDietHint: "Son alimentation et ce qu'il faut éviter",
    diet: "Alimentation",
    allergies: "Allergies",
    notes: "Notes",
    notesHint: "Habitudes, antécédents, tout le reste",
    noNotes: "Aucune note pour l'instant",
    added: (date: string) => `Ajouté le ${date}`,
  },

  editPet: {
    title: "Modifier le profil",
    basics: "L'essentiel",
    basicsHint: "Photo, nom et type",
    changePhoto: "Changer la photo",
    addPhoto: "Ajouter une photo",
    removePhoto: "Retirer la photo",
    name: "Nom",
    namePlaceholder: "Le nom de votre animal",
    petType: "Type d'animal",
    otherTypePlaceholder: "ex. Lapin, hamster, tortue",
    breed: "Race",
    breedPlaceholder: "ex. Golden retriever",
    details: "Détails",
    detailsHint: "Sexe, âge, poids et énergie",
    sex: "Sexe",
    birthday: "Date de naissance",
    birthdayLabel: (shown: string) => `Date de naissance : ${shown}`,
    birthdayHint: "Ouvre un sélecteur pour choisir le mois et l'année",
    monthAndYear: "Mois et année",
    clearBirthday: "Effacer la date de naissance",
    weight: "Poids",
    weightLabel: "Poids en kilogrammes",
    activityLevel: "Niveau d'activité",
    healthDiet: "Santé et alimentation",
    healthDietHint: "Son alimentation et ce qu'il faut éviter",
    diet: "Alimentation",
    dietPlaceholder: "ex. Croquettes deux fois par jour",
    allergies: "Allergies",
    allergiesPlaceholder: "ex. Poulet, pollen",
    notes: "Notes",
    notesHint: "Habitudes, antécédents, tout le reste",
    notesPlaceholder: "ex. A peur de l'orage, adore les caresses sur le ventre…",
    uploadFailedTitle: "Échec de l'envoi",
    uploadFailedBody: "Impossible d'envoyer la photo. Veuillez réessayer.",
    nameRequiredBody: "Votre animal a besoin d'un nom.",
    checkWeightTitle: "Vérifiez le poids",
    checkWeightBody: "Saisissez le poids en kilogrammes, par exemple 12,5.",
  },

  addPet: {
    title: "Ajouter un animal",
    info: "Infos",
    tabs: {
      describe: "Décrire",
      form: "Formulaire",
    },
    describePlaceholder:
      "ex. Max, golden retriever de 4 ans, mange deux fois par jour. Ou ajoutez simplement une photo ci-dessous, nous décrirons votre animal.",
    describePlaceholderShort: "ex. Max, golden retriever de 4 ans. Ou ajoutez simplement une photo ci-dessous.",
    describeLabel: "Décrivez votre animal",
    changePhoto: "Changer la photo",
    removePhoto: "Retirer la photo",
    addPhoto: "Ajouter une photo",
    recognizeHint: "Ajoutez une photo, nous décrirons votre animal",
    readingPhoto: "Nous regardons votre photo…",
    readingSteps: [
      "Nous regardons votre photo…",
      "Nous identifions la race…",
      "Nous estimons l'âge…",
      "Nous rédigeons la description…",
    ],
    expandEditor: "Écrire en plein écran",
    voice: {
      title: "Décrire à voix haute",
      subtitle: "Dites-nous son nom, son âge, ce qu'il mange et ses habitudes.",
      language: "Langue",
      tapToStart: "Touchez le micro et commencez à parler",
      listening: "Écoute en cours…",
      paused: "Touchez le micro pour continuer",
      polishing: "Nous mettons vos mots au propre…",
      example: "« Max est un beagle de 3 ans. Il mange deux fois par jour et adore les longues promenades. »",
      micLabel: (listening: boolean) => (listening ? "Arrêter l'écoute" : "Commencer l'écoute"),
      noSpeech: "Nous n'avons rien entendu. Touchez le micro et réessayez.",
      notAboutPetTitle: "Nous n'avons pas entendu votre animal",
      notAboutPetBody: "Réessayez en nous parlant de votre animal : son nom, son âge, ce qu'il mange.",
      permissionTitle: "Micro nécessaire",
      permissionBody: "Autorisez PETTO à utiliser le micro et la reconnaissance vocale dans les Réglages pour décrire votre animal à voix haute.",
      languageNotSupported: "Ce téléphone ne reconnaît pas la parole dans cette langue. Essayez-en une autre, ou écrivez plutôt.",
      needsUpdateTitle: "Mise à jour nécessaire",
      needsUpdateBody: "La saisie vocale nécessite la dernière version de PETTO. Veuillez mettre l'application à jour.",
      failed: "La saisie vocale a rencontré un problème. Veuillez réessayer.",
      openSettings: "Ouvrir les Réglages",
    },
    planHint: "Plus vous nous parlez de ses repas, de ses promenades et de sa santé, mieux nous adaptons son plan de soins.",
    reviewSubtitle: "Vérifiez ce que nous avons trouvé, puis complétez le reste.",
    aiFilled: "Rempli d'après votre description",
    profileDetails: "Détails du profil",
    nameNeeded: "Nécessaire pour créer le profil",
    aboutSection: "À propos",
    aboutSubtitle: "Type, race, âge et gabarit",
    careSection: "Soins et santé",
    careSubtitle: "Alimentation, allergies et le reste",
    weightPlaceholder: "ex. 12,5",
    editorHint: "Prenez votre temps. Chaque détail nous aide à mieux connaître votre animal.",
    photoFollowUp: "Ajoutez son nom, son âge et ses habitudes.",
    photoDescribeYourself: "Décrivez votre animal avec vos propres mots.",
    photoReadFailed: "Nous n'avons pas pu lire la photo. Décrivez votre animal avec vos propres mots.",
    notAPetTitle: "Cela ne ressemble pas à un animal",
    notAPetBody: "Nous n'avons trouvé aucun animal sur cette photo. Veuillez choisir une photo de votre animal.",
    unclearPhotoTitle: "Nous ne voyons pas bien votre animal",
    unclearPhotoBody:
      "La photo est trop sombre ou floue pour que nous puissions décrire votre animal. Vous pouvez la garder et le décrire vous-même, ou choisir une autre photo.",
    keepPhoto: "Garder cette photo",
    chooseAnotherPhoto: "Choisir une autre photo",
    tellUsMore: "Dites-nous-en plus",
    tellUsMoreBody: "Décrivez votre animal avec un peu plus de détails.",
    steps: {
      basic: "Infos de base",
      health: "Santé et soins",
      routine: "Routine",
      notes: "Notes",
    },
    stepLabel: (n: number, label: string, current: boolean, completed: boolean) =>
      `Étape ${n} : ${label}${current ? ", en cours" : ""}${completed ? ", terminée" : ""}`,
    basicInfo: "Informations de base",
    petName: "Nom de l'animal",
    petNamePlaceholder: "Comment s'appelle votre animal ?",
    petType: "Type d'animal",
    sex: "Sexe",
    dateOfBirth: "Date de naissance",
    selectBirthdate: "Choisir la date de naissance",
    birthdateLabel: (date: string) => `Choisir la date de naissance : ${date}`,
    healthCare: "Santé et soins",
    breed: "Race",
    breedPlaceholder: "ex. Golden retriever",
    weight: "Poids",
    activityLevel: "Niveau d'activité",
    diet: "Alimentation",
    dietPlaceholder: "ex. Croquettes deux fois par jour",
    allergies: "Allergies",
    allergiesPlaceholder: "ex. Poulet, pollen",
    additionalNotes: "Notes complémentaires",
    notes: "Notes",
    notesPlaceholder: "Habitudes particulières, antécédents médicaux, jouets préférés...",
    routineOptional:
      "Facultatif : renseignez ce que vous savez et nous créerons une routine de soins.",
    dailyRoutine: "Routine quotidienne",
    mealsPerDay: "Repas par jour",
    mealsLabel: (n: number) => `${n} repas`,
    firstMealTime: "Heure du premier repas",
    firstMealTimeLabel: (time: string) => `Heure du premier repas : ${time}`,
    walksPerDay: "Promenades par jour",
    playSessionsPerDay: "Séances de jeu par jour",
    medication: "Médicaments",
    takesMedication: "Suit un traitement",
    medicationName: "Nom du médicament",
    medicationPlaceholder: "ex. Comprimé antiparasitaire",
    medicationTime: "Heure du médicament",
    grooming: "Toilettage",
    groomingFrequency: "Fréquence du toilettage",
    vetVisit: "Visite vétérinaire",
    upcomingVetVisit: "Prochaine visite vétérinaire",
    vetVisitLabel: (date: string) => `Date de la visite vétérinaire : ${date}`,
    createProfile: "Créer le profil",
    choosePetType: "Choisir le type d'animal",
    searchPetType: "Rechercher un type d'animal...",
    clearSearch: "Effacer la recherche",
    useCustomType: (type: string) => `Utiliser « ${type} »`,
    understanding: "Nous découvrons\nvotre animal...",
    extracting: "Notre IA extrait les informations\nimportantes de votre description.",
    aiIllustration: "Robot IA analysant les informations de l'animal",
    aiFailed: "Nous n'avons pas pu lire votre description. Veuillez réessayer.",
    aiNotEnough:
      "Nous n'avons pas trouvé assez de détails dans votre description. Réessayez avec plus d'informations.",
    notSignedIn: "Vous n'êtes pas connecté. Veuillez vous reconnecter.",
    saveFailed: "Un problème est survenu. Veuillez réessayer.",
    editDetails: "Modifier les détails",
    doneEditing: "Terminer les modifications",
    resetChanges: "Annuler les modifications",
    saveEdits: "Enregistrer les modifications",
    meet: (name: string) => `Voici ${name}`,
    age: "Âge",
    activity: "Activité",
    name: "Nom",
    petNameShort: "Nom de l'animal",
    species: "Espèce",
    weightKg: "Poids (kg)",
    addField: (label: string) => `Ajouter : ${label.toLowerCase()}...`,
    addDiet: "Ajouter l'alimentation...",
    addNotes: "Ajouter des notes...",
    detailsUpdated: "Détails mis à jour",
    createNamedProfile: (name: string) => `Créer le profil ${de(name)}`,
    reviewHint: "Vérifiez et modifiez ce que vous voulez avant que nous créions le profil.",
    goBackAndRetry: "Revenir et réessayer",
    mealsPerDayShort: (n: number) => `${n} repas / jour`,
  },

  petDone: {
    allSet: "Tout est prêt",
    // A no-break space keeps the "!" with the name.
    welcome: (name: string) => `Bienvenue dans la famille, ${name} !`,
    routineTitle: (name: string) => `La routine de soins ${de(name)}`,
    activityCount: (n: number) => frenchCount(n, "# activité", "# activités"),
    fromDescription: "D'après votre description · Modifiable à tout moment",
    fromPreferences: "D'après vos réponses · Modifiable à tout moment",
    routineWhen: (times: string[], repeat: string) => `${times.join(", ")} · ${repeat}`,
    upNext: "À suivre",
    moreActivities: (n: number) => frenchCount(n, "Et # autre activité", "Et # autres activités"),
    settingUp: (name: string) => `Préparation de la routine ${de(name)}…`,
    noRoutineTitle: "Aucune activité pour l'instant",
    noRoutineBody: (name: string) =>
      `Ajoutez les repas, les promenades et les médicaments ${de(name)} depuis l'accueil, quand vous voulez.`,
    goHome: (name: string) => `Aller à l'accueil ${de(name)}`,
  },

  routineSetup: {
    preparing: (name: string) => `Préparation des suggestions pour ${name}...`,
    title: (name: string) => `Préparons la routine ${de(name)}`,
    subtitle: (name: string) =>
      `Voici des activités de soin suggérées d'après le profil ${de(name)}. Choisissez celles qui vous conviennent.`,
    itemLabel: (title: string, time: string) => `${title} à ${time}`,
    addSelected: (n: number) => `Ajouter la sélection (${n})`,
    repeat: {
      daily: "Tous les jours",
      once: "Une fois",
      weekly: "Chaque semaine",
      repeating: "Récurrent",
    },
  },

  care: {
    types: CARE_TYPES,
    activity: "Activité",
    status: {
      overdue: "En retard",
      snoozed: "Reporté",
      moved: "Déplacé",
      done: "Fait",
      skipped: "Passé",
      missed: "Manqué",
    },
    noReminder: "Sans rappel",
    completed: "Terminé",
    markComplete: "Marquer comme fait",
    newActivity: "Nouvelle activité",
    activityType: "Type d'activité",
    activityTypeHint: "Choisissez ce dont votre animal a besoin",
    title: "Titre",
    titleHint: "Ajoutez une courte description (facultatif)",
    titlePlaceholder: "ex. Petit-déjeuner, promenade du soir…",
    time: "Heure",
    timeHint: "À quel moment ?",
    repeat: "Répétition",
    repeatHint: "À quelle fréquence ?",
    repeatOptions: {
      daily: "Chaque jour",
      weekdays: "Certains jours",
      once: "Une fois",
    },
    reminder: "Rappel",
    reminderHint: "Recevez une notification au bon moment",
    headsUp: "Rappel anticipé",
    optional: "Facultatif",
    headsUpExplain: "Une notification en plus, avant l'heure",
    noRemindersTitle: "Aucun rappel pour cette activité",
    noRemindersBody: "Vous ne recevrez pas de notification à l'heure prévue.",
    selectDays: "Choisissez des jours",
    selectDaysBody: "Choisissez au moins un jour de la semaine.",
    createFailed: "Impossible de créer l'activité. Réessayez.",
    editActivity: "Modifier l'activité",
    thisOneOnly: "Les modifications ne s'appliquent qu'à celle-ci",
    oneTime: "Ponctuelle",
    everyDay: "Tous les jours",
    everyWeekdays: (days: number[]) => `Chaque ${days.map((d) => WEEKDAYS_SHORT[d]).join(", ")}`,
    everyNDays: (n: number) => `Tous les ${n} jours`,
    deleteActivity: "Supprimer cette activité",
    removesOnlyThis: "Supprime uniquement celle-ci",
    removesFromSchedule: "La retire de votre planning",
    when: "Quand",
    moveJustThis: "Déplacer uniquement celle-ci",
    pickNewTime: "Choisissez un autre jour ou une autre heure",
    day: "Jour",
    backTo: (slot: string) => `Revenir à : ${slot}`,
    moveBackTo: (slot: string) => `Remettre à : ${slot}`,
    justThisOne: "Uniquement pour celle-ci",
    whenToNotify: "Quand vous prévenir",
    noReminderThisOne: "Aucun rappel pour celle-ci",
    noReminderThisOneBody: "Vous ne recevrez pas de notification pour celle-ci.",
    cantEdit: "Impossible de modifier cette activité",
    cantEditBody: "Elle a été terminée, passée ou supprimée entre-temps.",
    saveFailed: "Impossible d'enregistrer vos modifications. Réessayez.",
    deleteTitle: "Supprimer cette activité ?",
    deleteRepeating: (title: string, when: string) =>
      `L'activité « ${title} » ${when} sera supprimée. Vos autres activités « ${title} » restent inchangées.`,
    deleteOnce: (title: string, when: string) =>
      `L'activité « ${title} » ${when} sera retirée de votre planning.`,
    slot: (day: "today" | "tomorrow" | null, date: string, time: string) =>
      `${day === "today" ? "aujourd'hui" : day === "tomorrow" ? "demain" : `le ${date}`} à ${time}`,
    earlier: (minutes: number) => `${minutes} minutes plus tôt`,
    later: (minutes: number) => `${minutes} minutes plus tard`,
    timeLabel: (time: string) => `Heure, ${time}`,
    timeHintPicker: "Ouvre un sélecteur pour choisir l'heure exacte",
    dayBefore: "Jour précédent",
    dayAfter: "Jour suivant",
    dayLabel: (day: string) => `Jour, ${day}`,
    dayHintPicker: "Ouvre un sélecteur pour choisir un jour",
    remindMe: "Me rappeler",
    noHeadsUp: "Sans rappel anticipé",
    none: "Aucun",
    suggested: "Suggéré",
    leadSuggested: (lead: string) => `${lead}, suggéré`,
    leadAt: (lead: string, time: string) => `${lead}, à ${time}`,
    remindMeAt: (time: string) => `Me rappeler à ${time}`,
    prep: (type: CareType, minutes: number): string => {
      switch (type) {
        case "feeding":
          return "préparer la nourriture";
        case "medication":
          return "trouver la dose et une friandise pour la cacher";
        case "exercise":
          return "terminer ce que vous faites et vous préparer à sortir";
        case "grooming":
          return "sortir la brosse, les serviettes et le shampooing";
        case "appointment":
          return minutes >= ONE_DAY
            ? "vous préparer, car certaines visites demandent d'être à jeun ou d'apporter un échantillon"
            : "prendre la caisse de transport et le carnet de santé, puis partir";
        default:
          return "vous préparer";
      }
    },
    remindedWhenDue: "Vous recevrez un rappel au bon moment",
    remindedAt: (time: string) => `Vous recevrez un rappel à ${time}`,
    headsUpTip: (lead: number, prep: string) =>
      `Astuce : un rappel anticipé ${leadTime(lead)} avant vous laisse le temps de ${prep}.`,
    headsUpThenReminder: (lead: number) => `Rappel anticipé ${leadTime(lead)} avant, puis votre rappel`,
    headsUpAtThenReminder: (when: string, time: string) =>
      `Rappel anticipé ${when}, puis votre rappel à ${time}`,
    givesTimeTo: (prep: string) => `Vous laisse le temps de ${prep}.`,
    headsUpAt: (time: string) => `à ${time}`,
    headsUpNightBefore: (time: string) => `à ${time} la veille au soir`,
    headsUpDayBefore: (time: string) => `la veille à ${time}`,
  },

  datePicker: {
    selectDate: "Choisir une date",
    selectEndDate: "Choisir la date de fin",
    tapLastDay: "Touchez le dernier jour de la période",
    tapDay: "Touchez un jour, ou deux pour une période",
    previousMonth: "Mois précédent",
    nextMonth: "Mois suivant",
    today: "Aujourd'hui",
    applyRange: "Appliquer la période",
    applyDate: "Appliquer la date",
  },

  photo: {
    addPhoto: "Ajouter une photo",
    recognizeHint: "Aidez-nous à reconnaître votre animal",
    takePhoto: "Prendre une photo",
    useCamera: "Utiliser l'appareil photo",
    chooseFromGallery: "Choisir dans la galerie",
    pickExisting: "Choisir une photo existante",
    cameraNeeded: "Accès à l'appareil photo requis",
    cameraNeededBody: "Autorisez l'accès à l'appareil photo dans les réglages de votre appareil.",
    photosNeeded: "Accès aux photos requis",
    photosNeededBody: "Autorisez l'accès à la photothèque dans les réglages de votre appareil.",
    uploadFailed: "Échec de l'envoi",
    uploadFailedBody: "Impossible d'envoyer l'image. Veuillez réessayer.",
    stages: {
      reading: "Préparation…",
      uploading: "Envoi…",
      finalizing: "Finalisation…",
      done: "Terminé !",
    },
  },

  editName: {
    title: "Modifier le nom",
    subtitle: "Comment Petto vous salue",
    yourName: "Votre nom",
    shownOnAccount: "Affiché sur votre compte",
    firstName: "Prénom",
    lastName: "Nom",
    lastNamePlaceholder: "Nom (facultatif)",
    firstNameRequired: "Saisissez au moins votre prénom.",
  },

  petFacts: {
    species: {
      dog: "Chien",
      cat: "Chat",
      bird: "Oiseau",
      fish: "Poisson",
      rabbit: "Lapin",
      hamster: "Hamster",
      "guinea pig": "Cochon d'Inde",
      turtle: "Tortue",
      snake: "Serpent",
      lizard: "Lézard",
      frog: "Grenouille",
      parrot: "Perroquet",
      ferret: "Furet",
      chinchilla: "Chinchilla",
      hedgehog: "Hérisson",
      horse: "Cheval",
      pig: "Cochon",
      goat: "Chèvre",
      chicken: "Poule",
      duck: "Canard",
      reptile: "Reptile",
      other: "Autre",
    },
    sex: {
      male: "Mâle",
      female: "Femelle",
    },
    activity: {
      low: "Faible",
      moderate: "Modéré",
      high: "Élevé",
    },
    activityDescribed: {
      low: "Calme",
      moderate: "Actif",
      high: "Très actif",
    },
    grooming: {
      none: "Aucun",
      weekly: "Hebdo",
      biweekly: "Bimensuel",
      monthly: "Mensuel",
    },
    ageMonths: (n: number) => `${n} mois`,
    ageYears: (n: number) => frenchCount(n, "# an", "# ans"),
  },

  reminders: {
    promptTitle: (name: string) => `Recevoir des rappels pour ${name} ?`,
    promptBody: (name: string) =>
      `Nous vous préviendrons quand il sera temps de nourrir ${name}, de sortir en promenade ou de donner un médicament, même quand PETTO est fermé.`,
    notNow: "Plus tard",
    turnOn: "Activer",
    channelName: "Rappels de soins",
    channelDescription:
      "Repas, promenades, médicaments et rendez-vous à l'heure prévue, et les rappels anticipés que vous définissez",
    yourPet: "votre animal",
    due: (type: CareType, pet: string, activity: string): string => {
      switch (type) {
        case "feeding":
          return `C'est l'heure de nourrir ${pet}`;
        case "medication":
          return `C'est l'heure du médicament ${de(pet)}`;
        case "exercise":
          return isWalk(activity)
            ? `C'est l'heure de promener ${pet}`
            : `C'est l'heure de l'exercice ${de(pet)}`;
        case "grooming":
          return `C'est l'heure du toilettage ${de(pet)}`;
        case "appointment":
          return `C'est l'heure du rendez-vous ${de(pet)}`;
        default:
          return `Rappel pour ${pet}`;
      }
    },
    headsUp: (type: CareType, pet: string, activity: string, when: string): string => {
      switch (type) {
        case "feeding":
          return `Le repas ${de(pet)} est ${when}`;
        case "medication":
          return `Le médicament ${de(pet)} est prévu ${when}`;
        case "exercise":
          return isWalk(activity)
            ? `La promenade ${de(pet)} est ${when}`
            : `L'exercice ${de(pet)} est ${when}`;
        case "grooming":
          return `Le toilettage ${de(pet)} est ${when}`;
        case "appointment":
          return `Le rendez-vous ${de(pet)} est ${when}`;
        default:
          return `Bientôt pour ${pet} : ${when}`;
      }
    },
    inMinutes: (minutes: number) => `dans ${leadTime(minutes)}`,
    tomorrow: "demain",
    tip: (type: CareType, activity: string): string | null => {
      switch (type) {
        case "feeding":
          return "Préparez la nourriture";
        case "medication":
          return "Préparez la dose";
        case "exercise":
          return isWalk(activity) ? "Prenez la laisse" : "Préparez-vous à jouer";
        case "grooming":
          return "Préparez le matériel";
        case "appointment":
          return "Partez à temps pour arriver à l'heure";
        default:
          return null;
      }
    },
    dueBody: (activity: string, time: string) => `${activity} · ${time}`,
    tomorrowBody: (activity: string, time: string) => `${activity} · demain à ${time}`,
    atBody: (activity: string, time: string) => `${activity} à ${time}`,
    withTip: (body: string, tip: string) => `${body} · ${tip}`,
  },

  suggestions: {
    breakfast: "Petit-déjeuner",
    dinner: "Dîner",
    morningWalk: "Promenade du matin",
    eveningWalk: "Promenade du soir",
    middayWalk: "Promenade de midi",
    playSession: "Séance de jeu",
    litterCheck: "Vérifier la litière",
    morningFeed: "Repas du matin",
    eveningFeed: "Repas du soir",
    freshWater: "Eau fraîche",
    cageCleaning: "Nettoyage de la cage",
    feeding: "Repas",
    waterCheck: "Contrôle de l'eau",
    tankCleaning: "Nettoyage de l'aquarium",
    morningHay: "Foin et granulés du matin",
    eveningVegetables: "Légumes du soir",
    freeRoam: "Temps de liberté",
    cageSpotClean: "Nettoyage rapide de la cage",
    medication: "Médicament",
  },
};
