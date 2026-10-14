// English, the source the other languages follow: fr.ts and ar.ts are typed
// against it, so a missing or extra key fails the typecheck. Anything that
// depends on a number or a name is a function, so each language handles its
// own grammar (Arabic has a dual, and its nouns change after 3–10 and 11–99).
// Shared with the server, which words reminders and suggestions from it: keep
// these files free of React Native imports.

import type { CareType } from "@/server/care/types";
import { englishCount } from "../plural";

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const ONE_DAY = 24 * 60;

/** 18:30 → "6:30 PM". */
function time(hours: number, minutes: number): string {
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

/** "Sep 22", or "Sep 22, 2025" with the year. */
function dayMonth(date: Date, withYear = false): string {
  const label = `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
  return withYear ? `${label}, ${date.getFullYear()}` : label;
}

/** 15 → "15 min", 60 → "1 hour", 90 → "1 h 30 min", 1440 → "1 day". */
function leadTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % ONE_DAY === 0) return englishCount(minutes / ONE_DAY, "1 day", "# days");
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return englishCount(hours, "1 hour", "# hours");
  return `${hours} h ${rest} min`;
}

const CARE_TYPES: Record<CareType, string> = {
  feeding: "Feeding",
  medication: "Medication",
  exercise: "Exercise",
  grooming: "Grooming",
  appointment: "Appointment",
  custom: "Custom",
};

/** A walk, in any of PETTO's languages, so a reminder can say "walk" rather than "exercise". */
export function isWalk(activity: string): boolean {
  return /walk|marche|promenade|balade|نزهة|مشي|تمشية/i.test(activity);
}

export const en = {
  /** This language's name, in itself, for the language picker. */
  languageName: "English",

  common: {
    loading: "Loading…",
    cancel: "Cancel",
    save: "Save",
    done: "Done",
    clear: "Clear",
    delete: "Delete",
    back: "Back",
    goBack: "Go back",
    moreOptions: "More options",
    next: "Next",
    close: "Close",
    continue: "Continue",
    retry: "Retry",
    tryAgain: "Try again",
    skipForNow: "Skip for now",
    error: "Error",
    somethingWentWrong: "Something went wrong",
    pleaseTryAgain: "Something went wrong. Please try again.",
    checkConnection: "Check your connection and try again.",
    couldntSave: "Couldn't save",
    notSet: "Not set",
    selectDate: "Select date",
    selectTime: "Select time",
    yourPet: "your pet",
    nameRequired: "Name required",
    giveYourPetAName: "Please give your pet a name.",
    kg: "kg",
    weight: (kg: string) => `${kg} kg`,
    /** Joins a label and its value for screen readers: "Name, Max". */
    labelValue: (label: string, value: string) => `${label}, ${value}`,
    hours24: "24h",
    petLimitTitle: "Pet limit reached",
    petLimitBody: (limit: number) => `PETTO holds up to ${limit} pets for now.`,
  },

  dates: {
    /** Short enough for a small circle: "Mon". */
    weekdaysShort: WEEKDAYS_SHORT,
    weekdaysLong: WEEKDAYS_LONG,
    /** The calendar's column heads, Sunday first. */
    weekdaysNarrow: ["S", "M", "T", "W", "T", "F", "S"],
    monthsLong: MONTHS_LONG,
    today: "Today",
    tomorrow: "Tomorrow",
    yesterday: "Yesterday",
    /** A day and a time: "Yesterday, 9:00 AM", "Mon, Sep 22, 9:00 AM". */
    dayAndTime: (day: string, time: string) => `${day}, ${time}`,
    time,
    dayMonth,
    /** "Mon, 22", in Home's day strip. */
    weekdayDay: (weekday: string, day: number) => `${weekday}, ${day}`,
    /** "Mon, Sep 22", or "Mon, Sep 22, 2025" with the year. */
    weekdayDayMonth: (date: Date, withYear = false) =>
      `${WEEKDAYS_SHORT[date.getDay()]}, ${dayMonth(date, withYear)}`,
    /** "June 2020". */
    monthYear: (month: number, year: number) => `${MONTHS_LONG[month]} ${year}`,
    /** Some days of the week, Sunday = 0: "Mon, Wed, Fri". */
    weekdayList: (days: number[]) => days.map((d) => WEEKDAYS_SHORT[d]).join(", "),
    /** "Sep 22 – Sep 25". */
    range: (from: string, to: string) => `${from} – ${to}`,
    /** "Yesterday", "3 days ago", "2 weeks ago", "4 months ago", "A year ago". */
    daysAgo: (days: number) => {
      if (days === 1) return "Yesterday";
      if (days < 14) return `${days} days ago`;
      if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
      if (days < 365) return `${Math.floor(days / 30)} months ago`;
      return englishCount(Math.floor(days / 365), "A year ago", "# years ago");
    },
    leadTime,
    /** "15 min before". */
    leadTimeBefore: (minutes: number) => `${leadTime(minutes)} before`,
    /** The iOS date picker's locale. */
    pickerLocale: "en_US",
  },

  tabs: {
    home: "Home",
    assistant: "Assistant",
    history: "History",
  },

  auth: {
    logo: "Petto logo",
    tagline: "Your next\nsmart pet care partner",
    continueWithEmail: "Continue with Email",
    continueWithGoogle: "Continue with Google",
    continueWithApple: "Continue with Apple",
    termsPrefix: "By continuing, you agree to our\n",
    terms: "Terms of Service",
    and: " and ",
    privacy: "Privacy Policy",
    termsSuffix: ".",
  },

  emailAuth: {
    brandLine: "Care. Share. Connect.",
    signInTitle: "Welcome back",
    signInSubtitle: "Sign in to continue your pet care journey.",
    signUpTitle: "Create your account",
    signUpSubtitle: "Join PETTO and give your pets the best care.",
    identifier: "Email or username",
    email: "Email address",
    username: "Username",
    usernameHint: "Shown on your profile. You can also sign in with it.",
    password: "Password",
    newPasswordPlaceholder: (n: number) => `At least ${n} characters`,
    confirmPassword: "Repeat password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    signIn: "Sign in",
    createAccount: "Create account",
    or: "or",
    noAccount: "New to PETTO?",
    createOne: "Create an account",
    haveAccount: "Already have an account?",
    signInInstead: "Sign in",
    checkEmailTitle: "Check your email",
    codeSentToLabel: "We've sent a 6-digit code to",
    codeSentToYourEmail: "We've sent a 6-digit code to your email.",
    newDeviceHint: "You're signing in on a new device, so we need to make sure it's you.",
    enterCode: "Enter the code",
    code: "Verification code",
    didntReceive: "Didn't receive the code?",
    /** `time` is a countdown, "0:30". */
    resendIn: (time: string) => `Resend code in ${time}`,
    resendCode: "Resend code",
    codeResent: "A new code is on its way.",
    backToSignIn: "Back to sign in",
  },

  /** Clerk's errors, which it words in English only, in each language. */
  authErrors: {
    identifierRequired: "Enter your email or username.",
    emailRequired: "Enter your email address.",
    usernameRequired: "Choose a username.",
    passwordRequired: "Enter your password.",
    passwordTooShort: (n: number) => `Use at least ${n} characters.`,
    passwordsDontMatch: "The passwords don't match.",
    codeRequired: "Enter the 6-digit code.",
    accountNotFound: "No account found with that email or username.",
    wrongPassword: "That password isn't right.",
    emailTaken: "This email is already used by a PETTO account.",
    usernameTaken: "This username is taken. Try another one.",
    invalidEmail: "Enter a valid email address.",
    invalidValue: "Check what you entered and try again.",
    invalidUsernameCharacters: "Usernames can only use letters a–z, numbers, - and _.",
    invalidUsernameLength: "This username is too short or too long.",
    pwnedPassword: "This password has appeared in a data breach. Choose a different one.",
    weakPassword: "This password is too easy to guess. Choose a stronger one.",
    wrongCode: "That code isn't right. Check it and try again.",
    codeExpired: "That code has expired. Send a new one.",
    tooManyAttempts: "Too many attempts. Wait a moment and try again.",
    useSocial: "This account signs in with Google or Apple. Use that button instead.",
  },

  forgotPassword: {
    link: "Forgot your password?",
    title: "Forgot your password?",
    subtitle: "Enter your email or username and we'll send you a code to reset it.",
    sendCode: "Send code",
    codeNote: "Enter it to choose a new password.",
    newTitle: "Create a new password",
    newSubtitle: "Choose a new password for your account. You'll be signed in right after.",
    save: "Save and sign in",
  },

  changePassword: {
    row: "Password",
    change: "Change",
    title: "Change password",
    subtitle: "Keep your account secure",
    currentTitle: "Your current password",
    current: "Current password",
    currentPlaceholder: "Your current password",
    newTitle: "Your new password",
    new: "New password",
    confirm: "Repeat new password",
    confirmPlaceholder: "Type the new password again",
    sameAsCurrent: "Choose a password different from your current one.",
    otherDevicesHint: "You'll stay signed in here. Other devices will be signed out.",
    confirmNote: "To keep your account safe, we need to make sure it's you before changing your password.",
    save: "Change password",
    changedTitle: "Password changed",
    changedBody: "Use your new password the next time you sign in.",
  },

  onboarding: {
    steps: {
      welcome: {
        title: "Meet your pet's everyday care companion",
        subtitle: "Keep care, reminders, history, and helpful AI in one simple place.",
        button: "See how PETTO helps",
      },
      dailyCare: {
        title: "Know what your pet needs today",
        subtitle: "See today's care at a glance and stay on top of the moments that matter.",
        button: "Next",
      },
      reminders: {
        title: "Never miss the important moments",
        subtitle: "Set one-time or recurring reminders that fit your routine.",
        button: "Next",
      },
      aiHistory: {
        title: "Understand your pet, with PETTO AI",
        subtitle:
          "Ask about routines, today's care, and recent activity with your pet's context built in.",
        button: "Next",
      },
      ready: {
        title: "Care. Share. Connect.",
        subtitle: "You're ready to make PETTO part of your pet's everyday routine.",
        button: "Let's get started",
      },
    },
    skip: "Skip",
    skipLabel: "Skip onboarding",
  },

  home: {
    settingUpAccount: "Setting up your account",
    settingUpBody: "This usually takes just a moment.",
    openMenu: "Open menu",
    switchPet: (current: string) => `Switch pet, current: ${current}`,
    notifications: "Notifications",
    notificationsUnread: "Notifications, unread",
    from: "From",
    to: "To",
    clearRange: "Clear range",
    backToToday: "Back to today",
    openCalendar: "Open calendar",
    calendar: "Calendar",
    filterBy: (label: string) => `Filter by ${label}`,
    clearFilters: "Clear all filters",
    clear: "Clear",
    nothingPlanned: "Nothing planned yet",
    addFirstActivity: (pet: string) => `Add your first care activity for ${pet}.`,
    quickAdd: {
      feeding: "Feeding",
      walk: "Walk",
      medication: "Medication",
      vetVisit: "Vet visit",
    },
    addPreset: (label: string) => `Add ${label}`,
    overdue: "Overdue",
    doneCount: (done: number, total: number) => `${done} of ${total} done`,
    allDoneToday: "All done for today!",
    noActivitiesThisDay: "No activities for this day",
    periods: {
      morning: "Morning",
      afternoon: "Afternoon",
      evening: "Evening",
    },
    addCareActivity: "Add care activity",
    yourPets: "Your pets",
    chooseWho: "Choose who you're caring for",
    selectPet: (name: string) => `Select ${name}`,
    addNewPet: "Add a new pet",
    noReminder: "No reminder",
    headsUpBefore: (lead: string) => `Heads-up ${lead}`,
    complete: "Complete",
    completeHint: "Mark it as done",
    skip: "Skip",
    skipHint: "Skip it this time",
    edit: "Edit",
    editHint: "Change the time or reminder, or delete it",
    snooze: "Snooze",
    snoozeHint: "Remind me again a little later",
    /** A snooze choice, on Home and on a reminder's button: "Snooze 15 min", "Snooze 1 hour". */
    snoozeFor: (minutes: number) => `Snooze ${leadTime(minutes)}`,
    /** The sheet's subtitle for a snoozed activity; `time` is already formatted. */
    snoozedUntil: (time: string) => `Snoozed until ${time}`,
    swipeDone: "Done",
    swipeSkip: "Skip",
    swipeEdit: "Edit",
    pastDay: (ago: string) => `Past day · ${ago}`,
    pastDayLabel: (date: string, ago: string) => `Viewing a past day, ${date}, ${ago}`,
    pastDayHint: "Opens the calendar to pick another day",
    /** Overdue by under an hour: "35m late". */
    minutesLate: (minutes: number) => `${minutes}m late`,
    /** Overdue by under a day: "2h late". */
    hoursLate: (hours: number) => `${hours}h late`,
    failedComplete: "Failed to complete. Please try again.",
    failedSkip: "Failed to skip. Please try again.",
    failedDelete: "Failed to delete. Please try again.",
  },

  history: {
    title: "History",
    openCalendar: "Open calendar",
    calendar: "Calendar",
    showingRange: (range: string) => `Showing ${range}. Show all history`,
    nothingLogged: "Nothing logged",
    nothingOn: (day: string) => `No completed, skipped or missed activities on ${day}.`,
    nothingBetween: (from: string, to: string) =>
      `No completed, skipped or missed activities from ${from} to ${to}.`,
    showAll: "Show all history",
    noHistory: "No history yet",
    noHistoryBody: "Completed, skipped and missed care activities will appear here.",
    /** A missed activity's sheet: changing it to done or skipped after the fact. */
    missedOn: (day: string, time: string) => `Missed · ${day}, ${time}`,
    missedHint: "Shows options to mark it done or skipped",
    markDone: "It was done",
    markDoneHint: "You did it but didn't tap it in time",
    markSkipped: "It was skipped",
    markSkippedHint: "It didn't happen, on purpose",
    updateFailed: "Couldn't update this activity. Please try again.",
    loadingMore: "Loading earlier activities",
    loadMoreFailed: "Couldn't load earlier activities.",
  },

  assistant: {
    title: (name: string) => `Ask about ${name}`,
    messagePlaceholder: "Type a message…",
    send: "Send",
    disclaimer: "PETTO isn't a veterinarian.",
    /** A reminder the assistant offers to add to the pet's routine. */
    addReminder: "Add reminder",
    /** When an offered activity happens: "Every day at 9:00 PM", "Tomorrow at 8:00 AM and 8:00 PM". */
    atTimes: (when: string, times: string[]) =>
      `${when} at ${times.length > 1 ? `${times.slice(0, -1).join(", ")} and ${times[times.length - 1]}` : times[0]}`,
    addToCare: (name: string) => `Add to ${name}'s care`,
    added: (name: string) => `Added to ${name}'s care`,
    /** Adds every activity a reply offers that's still open. */
    addAll: (n: number) => `Add all (${n})`,
    /** A health record entry the assistant offers to add. */
    /** The health record as a PDF, offered under a reply. */
    healthReport: {
      title: "Health record PDF",
      detail: (name: string) => `${name}'s vaccines, vet visits, medicines and allergies, ready to save or share.`,
      download: "Download PDF",
    },
    health: {
      alsoInRecord: (name: string) => `Also saved in ${name}'s health record`,
      title: "For the health record",
      addToRecord: (name: string) => `Add to ${name}'s health record`,
      added: (name: string) => `Added to ${name}'s health record`,
      remindsOn: (date: string) => `PETTO will remind you on ${date}`,
      addFailed: "This couldn't be added to the health record. Please try again.",
    },
    addFailed: "Couldn't add this activity. Please try again.",
    dismiss: "Dismiss",
    /** For screen readers, while the reply is on its way. */
    typing: "PETTO is typing",
    /** The pill that goes down to a reply being written. */
    jumpToReply: "PETTO is replying. Go to the latest message",
    replyFailed: "Sorry, I couldn't answer just now.",
    sendFailed: "Your message couldn't be sent. Check your connection and try again.",
    loadFailed: "Couldn't load the conversation.",
    /** The first message of an empty chat, not saved. */
    welcome: (name: string) =>
      `Hi! I'm PETTO's assistant. Ask me anything about ${name}'s health, food or behaviour, or ask me to set a reminder.`,
    /** Questions the owner can tap to start, in their own voice. */
    starters: (name: string) => [
      `Remind me about ${name}'s pill at 9pm`,
      `What should ${name} eat each day?`,
      `When is ${name}'s next vaccine due?`,
    ],
    /** When today's allowance runs out on a send. */
    limitReachedTitle: "That's all for today",
    limitReachedBody: "You've used all of today's assistant messages. You can ask again tomorrow.",
    /** Under the message field once today's allowance is used. */
    limitNote: "No messages left today. See you tomorrow!",
    attachPhoto: "Add a photo",
    removePhoto: "Remove photo",
    photoHint: "Show the assistant what you're asking about",
    /** For screen readers, on a photo in the chat. */
    sentPhoto: "Photo you sent",
    /** The mic in place of the send button while the field is empty. */
    speak: "Speak your message",
    voiceTitle: "Ask by voice",
    voiceSubtitle: (name: string) => `Ask anything about ${name}.`,
    voiceExample: (name: string) => `“How often should ${name} eat?”`,
    clearChat: "Clear conversation",
    /** The button that goes back to the first message. */
    scrollToTop: "Back to the top",
    clearChatTitle: "Clear this conversation?",
    clearChatBody: (name: string) =>
      `Your messages about ${name} will be deleted. Activities you added stay in ${name}'s care.`,
  },

  notifications: {
    title: "Notifications",
    unreadCount: (n: number) => `${n} unread`,
    allRead: "All read",
    caughtUp: "You're all caught up",
    caughtUpBody: "Reminders for your pets' care will show up here.",
    clearAll: "Clear all",
    readAll: "Read all",
    read: "Read",
    unread: "Unread",
    clear: "Clear",
    clearAllTitle: "Clear all notifications?",
    clearAllBody: "This removes your whole notification history.",
    updateFailed: "Couldn't update the notification. Please try again.",
    clearFailed: "Couldn't clear the notification. Please try again.",
    readAllFailed: "Couldn't mark your notifications as read. Please try again.",
    clearAllFailed: "Couldn't clear your notifications. Please try again.",
    rowLabel: (unread: boolean, headsUp: boolean, title: string, body: string) =>
      `${unread ? "Unread. " : ""}${headsUp ? "Heads-up. " : ""}${title}. ${body}`,
  },

  profile: {
    title: "Account",
    petParent: "Pet Parent",
    freePlan: "Free plan",
    today: "Today",
    billingSection: "Subscription & billing",
    subscription: "Subscription",
    free: "Free",
    billingHistory: "Billing history",
    noPayments: "No payments yet",
    plusPlan: "PETTO Plus",
    accountSection: "Account",
    name: "Name",
    addName: "Add your name",
    username: "Username",
    signedInWith: "Signed in with",
    email: "Email",
    memberSince: "Member since",
    signOut: "Sign out",
    signOutConfirm: "Are you sure you want to sign out?",
    deleteAccount: "Delete account",
    deleteTitle: "Delete account?",
    deleteBody:
      "This will permanently delete your account, all your pets, and all associated data. This cannot be undone.",
    deleteConfirm: "Delete my account",
    sureTitle: "Are you absolutely sure?",
    sureBody: "This action is permanent and cannot be reversed.",
    sureConfirm: "Yes, delete everything",
    assistantMessages: "Assistant messages",
    allowanceResets: "Your daily allowance resets every day",
    usedToday: "Assistant messages used today",
    messagesLeft: (n: number) => englishCount(n, "1 message left today", "# messages left today"),
    openAssistant: "Open the assistant",
    askAssistant: "Ask the assistant",
  },

  settings: {
    title: "Settings",
    appearance: "Appearance",
    system: "System",
    light: "Light",
    dark: "Dark",
    appearanceLabel: (label: string) => `${label} appearance`,
    followsDevice: (dark: boolean) =>
      `Matches your device, which is in ${dark ? "dark" : "light"} mode right now.`,
    staysFixed: (dark: boolean) => `PETTO stays ${dark ? "dark" : "light"}, whatever your device uses.`,
    language: "Language",
    languageHint: "PETTO speaks your language everywhere: screens, reminders and suggestions.",
    restartTitle: "Restart PETTO?",
    /** Shown in the language being picked, so it can be read by someone who reads only that one. */
    restartBody: "PETTO restarts to switch to English, which reads left to right.",
    restart: "Restart",
    preferences: "Preferences",
    /** The Notifications card: push on or off, changed in the phone's own settings. */
    notifications: "Notifications",
    pushLabel: "Push notifications",
    pushOn: "On",
    pushOff: "Off",
    pushTurnOn: "Turn on",
    pushHintOn:
      "Reminders reach you even when PETTO is closed. To turn them off, open your phone's notification settings.",
    pushHintOff:
      "Reminders are off, so you won't hear when care is due. Turn them back on in your phone's notification settings.",
    pushHintAsk: "Turn on reminders to hear when it's time to feed, walk or give medication.",
    pushOpensSettings: "Opens your phone's notification settings for PETTO",
    about: "About",
    version: "Version",
  },

  menu: {
    title: "Menu",
    close: "Close menu",
    account: "Account",
    openProfile: "Open your profile",
    yourProfile: "Your profile",
    sections: {
      petCare: "Pet Care",
      app: "App",
      getHelp: "Get Help",
    },
    myPets: "My Pets",
    healthRecords: "Health Records",
    healthRecordsHint: "Vaccines, vet visits and papers",
    notifications: "Notifications",
    settings: "Settings",
    settingsHint: "Appearance, language, reminders",
    reportIssue: "Report App Issue",
    helpCenter: "Help Center",
    privacyCenter: "Privacy Center",
    contactUs: "Contact Us",
    rate: "Rate Petto",
    // Shown when the store page can't be opened, e.g. before Petto is published.
    rateUnavailableTitle: "Not in the store yet",
    rateUnavailableMessage: "Petto isn't available in the store yet. You'll be able to rate it here once it is.",
    about: "About",
    aboutHint: "Terms, privacy and app version",
    /** The PETTO Plus row under the profile. */
    plus: "PETTO Plus",
    plusHint: "More for every pet",
    /** The badge on a feature the owner hasn't opened yet. */
    newBadge: "New",
    withNew: (label: string) => `${label}, new`,
    unreadLabel: (label: string, count: string) => `${label}, ${count} unread`,
    signOut: "Sign out",
    signOutConfirm: "Are you sure you want to sign out?",
    activePet: "Active pet",
    activePetLabel: (details: string) => `Active pet, ${details}`,
    showOtherPets: "Shows your other pets to switch to",
    switch: "Switch",
    switchTo: (name: string) => `Switch to ${name}`,
  },

  /** The menu's "Report App Issue" sheet; reports go to Sentry's User Feedback. */
  reportIssue: {
    title: "Report an issue",
    subtitle: "Help us make Petto better",
    kind: "What's it about?",
    kinds: {
      bug: "Bug",
      display: "Display",
      idea: "Idea",
      other: "Other",
    },
    whatHappened: "What happened?",
    whatHappenedHint: "What you were doing, and what went wrong",
    placeholder: "e.g. The walk reminder didn't arrive this morning…",
    screenshot: "Screenshot",
    screenshotHint: "Optional, but it helps us a lot",
    addScreenshot: "Attach a screenshot",
    addScreenshotHint: "Pick one from your photos",
    removeScreenshot: "Remove screenshot",
    screenshotFailed: "Couldn't attach that picture",
    privacyTip:
      "Your app version, your device and your last steps in the app are sent with your report, to help us find the problem.",
    send: "Send",
    messageRequired: "Tell us what happened",
    messageRequiredBody: "Add a few words about the issue before sending.",
    sentTitle: "Thanks for letting us know",
    sentBody: "Your report has been sent. We'll look into it.",
  },

  about: {
    title: "About",
    /** Opens the website's About page: what PETTO is, and who makes it. */
    aboutPetto: "About PETTO and its team",
    termsOfUse: "Terms of use",
    privacyPolicy: "Privacy policy",
    /** The app on this device: "PETTO for iOS". */
    appFor: (app: string, platform: string) => `${app} for ${platform}`,
    /** The installed version, then its build number: "1.0.0 (42)". */
    version: (version: string, build: string | null) => (build ? `${version} (${build})` : version),
    versionLabel: (version: string, build: string | null) =>
      build ? `Version ${version}, build ${build}` : `Version ${version}`,
  },

  /** The menu's Privacy Center: what PETTO keeps, in plain words, and where to control it. */
  privacyCenter: {
    title: "Privacy Center",
    introTitle: "Your privacy at PETTO",
    introBody:
      "What PETTO keeps about you and your pets, and how to control it. We don't sell your information or use it for advertising.",
    whatWeKeep: "What we keep",
    keepAccount: "Your account",
    keepAccountBody:
      "Your email and username, or your name, email and picture from Apple or Google. Your password stays with our sign-in provider, never on PETTO's servers.",
    keepPets: "Your pets",
    keepPetsBody:
      "Their profiles and photos, and how you described them: in writing, by voice or with a photo.",
    keepCare: "Their care",
    keepCareBody: "Activities, reminders, and what was done, skipped or missed.",
    keepHealth: "Health records",
    keepHealthBody:
      "Vaccines, vet visits, medicines and allergies, and the vet papers you add. Papers are private files, deleted with the pet or your account.",
    keepChats: "Assistant chats",
    keepChatsBody:
      "Your messages and photos for the assistant, and its replies, until you clear them.",
    keepPlus: "PETTO Plus",
    keepPlusBody:
      "If you subscribe, your plan, its dates and each change to it. Apple or Google takes the payment: PETTO never sees your card.",
    keepDevice: "Your phone",
    keepDeviceBody:
      "A notification token, the phone's model, your time zone and language, so reminders arrive on time. Your phone also keeps a copy of your pets and their week, the next two days' reminders and what your widgets show, so PETTO works offline. Signing out removes it.",
    keepDiagnostics: "Diagnostics",
    keepDiagnosticsBody:
      "Error reports, to fix problems. Some sessions are recorded with all text and pictures hidden.",
    aiSection: "PETTO AI",
    aiTitle: "How the AI uses what you share",
    aiBody:
      "Your pet descriptions, the photos you ask it to look at, the vet papers you add and your assistant messages go to Anthropic (Claude), with your pet's profile, schedule and health record, and your plan and what you've used of it today. Nothing read from your papers is saved until you've checked it, and if they change a detail of your pet's summary, the AI writes it again. Anthropic may not train its models on any of it.",
    aiVoice: "Your voice",
    aiVoiceBody:
      "Your phone turns what you say into text. PETTO only receives the text, never the recording.",
    aiTip:
      "Only share things about your pet. There's no need to include anything personal.",
    controls: "Your controls",
    controlName: "Your name",
    controlNameHint: "Change it in your Account",
    controlPets: "Pets and photos",
    controlPetsHint: "Edit or delete a pet, or change its photo",
    controlHealth: "Health records",
    controlHealthHint: "Add or delete vet papers, edit entries or export a PDF",
    controlChats: "Assistant conversations",
    controlChatsHint: "Clear a conversation from the chat's menu",
    controlNotifications: "Notification history",
    controlNotificationsHint: "Clear the notifications you've received",
    controlPermissions: "Phone permissions",
    controlPermissionsHint: "Notifications, camera, photos and microphone",
    controlPlus: "PETTO Plus",
    controlPlusHint: "See your plan, manage or cancel it",
    controlDelete: "Delete account",
    controlDeleteHint: "Deletes your account, your pets' information, health records and chats",
    requests: "Ask us",
    requestsBody:
      "Write to us for a copy of your information, to correct or delete it (photos included), or to object to how we use it. We reply within 30 days.",
    sendRequest: "Send a privacy request",
    /** The subject of the email it opens. */
    requestSubject: "PETTO: privacy request",
    noMailTitle: "No mail app",
    noMailBody: (email: string) => `Write to us at ${email}.`,
    readMore: "Read more",
  },

  pets: {
    title: "My Pets",
    count: (n: number) => englishCount(n, "1 pet", "# pets"),
    loadFailed: "Couldn't load your pets",
    noPets: "No pets yet",
    noPetsBody: "Add your first pet and PETTO will shape a care routine around them.",
    addPet: "Add a pet",
    addNewPet: "Add a new pet",
    addNewPetBody: "Every pet gets their own care routine and reminders.",
    cardView: "Card view",
    listView: "List view",
    deleteFailedTitle: "Couldn't delete",
    deleteFailedBody: (name: string) => `${name} is still here. Please try again.`,
    deleteTitle: (name: string) => `Delete ${name}?`,
    deleteBody: (name: string) =>
      `${name}'s profile, care activities and reminders will be removed. This can't be undone.`,
    active: "Active",
    activePet: "active pet",
    makeActive: "Make active",
    showOnHome: (name: string) => `Show ${name} on Home`,
    opensProfile: "Opens their full profile",
    bringsToFront: "Brings them to the front",
    bringsItToFront: "Brings it to the front",
    age: "Age",
    weight: "Weight",
    sex: "Sex",
    about: (name: string) => `About ${name}`,
    deletePet: (name: string) => `Delete ${name}`,
    editProfile: "Edit profile",
    editPetProfile: (name: string) => `Edit ${name}'s profile`,
    profileTitle: "Pet Profile",
    summarizedBy: "Summarized by PETTO",
    details: "Details",
    detailsHint: "Who they are at a glance",
    type: "Type",
    breed: "Breed",
    birthday: "Birthday",
    activityLevel: "Activity level",
    healthDiet: "Health & diet",
    healthDietHint: "What they eat and what to avoid",
    diet: "Diet",
    allergies: "Allergies",
    notes: "Notes",
    notesHint: "Habits, history, anything else",
    noNotes: "No notes yet",
    added: (date: string) => `Added ${date}`,
  },

  editPet: {
    title: "Edit Profile",
    basics: "Basics",
    basicsHint: "Photo, name and type",
    changePhoto: "Change photo",
    addPhoto: "Add a photo",
    removePhoto: "Remove photo",
    name: "Name",
    namePlaceholder: "Your pet's name",
    petType: "Pet type",
    otherTypePlaceholder: "e.g. Rabbit, Hamster, Turtle",
    breed: "Breed",
    breedPlaceholder: "e.g. Golden Retriever",
    details: "Details",
    detailsHint: "Sex, age, size and energy",
    sex: "Sex",
    birthday: "Birthday",
    birthdayLabel: (shown: string) => `Birthday: ${shown}`,
    birthdayHint: "Opens a picker to choose the month and year",
    monthAndYear: "Month and year",
    clearBirthday: "Clear birthday",
    weight: "Weight",
    weightLabel: "Weight in kilograms",
    activityLevel: "Activity level",
    healthDiet: "Health & diet",
    healthDietHint: "What they eat and what to avoid",
    diet: "Diet",
    dietPlaceholder: "e.g. Dry food twice a day",
    allergies: "Allergies",
    allergiesPlaceholder: "e.g. Chicken, pollen",
    notes: "Notes",
    notesHint: "Habits, history, anything else",
    notesPlaceholder: "e.g. Scared of thunder, loves belly rubs…",
    uploadFailedTitle: "Upload failed",
    uploadFailedBody: "Couldn't upload the photo. Please try again.",
    nameRequiredBody: "Your pet needs a name.",
    checkWeightTitle: "Check the weight",
    checkWeightBody: "Enter the weight in kilograms, like 12.5.",
  },

  /** The Add a pet flow: its screen, its sheet and the review before saving. */
  addPet: {
    title: "Add a pet",
    info: "Info",
    tabs: {
      describe: "Describe",
      form: "Form",
    },
    describePlaceholder:
      "e.g. Max, 4 year old golden retriever, eats twice a day. Or just add a photo and we'll describe your pet.",
    describePlaceholderShort: "e.g. Max, 4 year old golden retriever. Or just add a photo below.",
    describeLabel: "Describe your pet",
    changePhoto: "Change photo",
    removePhoto: "Remove photo",
    addPhoto: "Add a photo",
    recognizeHint: "Add a photo and we'll describe your pet",
    // The photo row at the top of the Describe tab.
    photoCard: {
      title: "Add your pet's photo",
      addedTitle: "Your pet's photo",
      addHint: "Upload a photo or take a picture",
      changeHint: "Tap to change it",
      analyzing: "Our AI is reading it",
    },
    // The AI describing the pet from the Describe tab's photo.
    readingPhoto: "Looking at your photo…",
    // Shown one after another while the AI reads the photo; the last stays while it writes.
    readingSteps: [
      "Looking at your photo…",
      "Spotting the breed…",
      "Estimating the age…",
      "Writing the description…",
    ],
    expandEditor: "Write in full screen",
    // Describing the pet by voice, from the Describe tab's mic.
    voice: {
      title: "Describe by voice",
      subtitle: "Tell us their name, age, food and habits.",
      language: "Language",
      tapToStart: "Tap the mic and start talking",
      listening: "Listening…",
      paused: "Tap the mic to keep talking",
      polishing: "Tidying up your words…",
      example: "“Max is a 3 year old beagle. He eats twice a day and loves long walks.”",
      micLabel: (listening: boolean): string => (listening ? "Stop listening" : "Start listening"),
      noSpeech: "We didn't hear anything. Tap the mic and try again.",
      notAboutPetTitle: "We couldn't hear your pet",
      notAboutPetBody: "Try again and tell us about your pet: their name, age, what they eat.",
      permissionTitle: "Microphone needed",
      permissionBody: "Allow PETTO to use the microphone and speech recognition in Settings to describe your pet by voice.",
      languageNotSupported: "This phone can't recognise speech in this language. Try another one, or type instead.",
      needsUpdateTitle: "Update needed",
      needsUpdateBody: "Voice input needs the latest version of PETTO. Please update the app.",
      failed: "Something went wrong with voice input. Please try again.",
      openSettings: "Open Settings",
    },
    planHint: "The more you tell us about their meals, walks and health, the better we can tailor their care plan.",
    // The review before the profile is created.
    reviewSubtitle: "Check what we found, then fill in the rest.",
    aiFilled: "Filled in from your description",
    profileDetails: "Profile details",
    nameNeeded: "Needed to create the profile",
    aboutSection: "About",
    aboutSubtitle: "Type, breed, age and size",
    careSection: "Care & health",
    careSubtitle: "Food, allergies and anything else",
    weightPlaceholder: "e.g. 12.5",
    editorHint: "Take your time. Everything you add helps us get to know your pet.",
    photoFollowUp: "Add their name, age and anything about their habits.",
    photoDescribeYourself: "Tell us about your pet in your own words.",
    photoReadFailed: "We couldn't read the photo. Describe your pet in your own words.",
    notAPetTitle: "That doesn't look like a pet",
    notAPetBody: "We couldn't find an animal in this photo. Please choose a photo of your pet.",
    unclearPhotoTitle: "We can't see your pet clearly",
    unclearPhotoBody:
      "The photo is too dark or blurry for us to describe your pet. You can keep it and describe them yourself, or choose another photo.",
    keepPhoto: "Keep this photo",
    chooseAnotherPhoto: "Choose another photo",
    tellUsMore: "Tell us more",
    tellUsMoreBody: "Please describe your pet in a bit more detail.",
    steps: {
      basic: "Basic Info",
      health: "Health Records",
      routine: "Routine",
      notes: "Notes",
    },
    stepLabel: (n: number, label: string, current: boolean, completed: boolean) =>
      `Step ${n}: ${label}${current ? ", current" : ""}${completed ? ", completed" : ""}`,
    basicInfo: "Basic Information",
    petName: "Pet's Name",
    petNamePlaceholder: "What's your pet called?",
    petType: "Pet Type",
    sex: "Sex",
    dateOfBirth: "Date of Birth",
    selectBirthdate: "Select birthdate",
    birthdateLabel: (date: string) => `Select birthdate: ${date}`,
    healthCare: "Health Records",
    breed: "Breed",
    breedPlaceholder: "e.g. Golden Retriever",
    weight: "Weight",
    activityLevel: "Activity Level",
    diet: "Diet",
    dietPlaceholder: "e.g. Dry food twice a day",
    allergies: "Allergies",
    allergiesPlaceholder: "e.g. Chicken, pollen",
    additionalNotes: "Additional Notes",
    notes: "Notes",
    notesPlaceholder: "Special habits, medical history, favorite toys...",
    routineOptional: "Optional — fill in what you know and we'll build a care routine.",
    dailyRoutine: "Daily Routine",
    mealsPerDay: "Meals per day",
    mealsLabel: (n: number) => englishCount(n, "1 meal", "# meals"),
    firstMealTime: "First meal time",
    firstMealTimeLabel: (time: string) => `First meal time: ${time}`,
    walksPerDay: "Walks per day",
    playSessionsPerDay: "Play sessions per day",
    medication: "Medication",
    takesMedication: "Takes medication",
    medicationName: "Medication name",
    medicationPlaceholder: "e.g. Heartworm pill",
    medicationTime: "Medication time",
    medicationTimeLabel: (time: string) => `Medication time: ${time}`,
    grooming: "Grooming",
    groomingFrequency: "Grooming frequency",
    vetVisit: "Vet Visit",
    upcomingVetVisit: "Upcoming vet visit",
    vetVisitLabel: (date: string) => `Vet visit date: ${date}`,
    createProfile: "Create pet profile",
    choosePetType: "Choose pet type",
    searchPetType: "Search pet type...",
    clearSearch: "Clear search",
    useCustomType: (type: string) => `Use "${type}"`,
    understanding: "Understanding\nyour pet...",
    extracting: "Our AI is extracting the important\ninformation from your description.",
    aiIllustration: "AI robot analyzing pet information",
    aiFailed: "We couldn't read your description. Please try again.",
    aiNotEnough:
      "We couldn't find enough details in your description. Please try again with more information.",
    notSignedIn: "You're not signed in. Please sign in again.",
    saveFailed: "Something went wrong. Please try again.",
    // Review
    editDetails: "Edit details",
    doneEditing: "Done editing",
    resetChanges: "Reset changes",
    saveEdits: "Save edits",
    meet: (name: string) => `Meet ${name}`,
    age: "Age",
    activity: "Activity",
    name: "Name",
    petNameShort: "Pet name",
    species: "Species",
    weightKg: "Weight (kg)",
    addField: (label: string) => `Add ${label.toLowerCase()}...`,
    addDiet: "Add diet...",
    addNotes: "Add notes...",
    detailsUpdated: "Details updated",
    createNamedProfile: (name: string) => `Create ${name}'s profile`,
    reviewHint: "Review and edit anything before we create the profile.",
    goBackAndRetry: "Go back and try again",
    /** "2 meals / day", read from the diet the owner typed. */
    mealsPerDayShort: (n: number) => englishCount(n, "1 meal / day", "# meals / day"),
  },

  petDone: {
    allSet: "You're all set",
    welcome: (name: string) => `Welcome to the family, ${name}!`,
    routineTitle: (name: string) => `${name}'s care routine`,
    activityCount: (n: number) => englishCount(n, "1 activity", "# activities"),
    fromDescription: "Based on what you told us · Edit anytime",
    fromPreferences: "Based on your answers · Edit anytime",
    /** An activity's times and how often it comes round: "8:00 AM, 6:00 PM · Every day". */
    routineWhen: (times: string[], repeat: string) => `${times.join(", ")} · ${repeat}`,
    upNext: "Up next",
    /** Below the activities the card has room for. */
    moreActivities: (n: number) => englishCount(n, "And 1 more activity", "And # more activities"),
    settingUp: (name: string) => `Preparing ${name}'s routine…`,
    noRoutineTitle: "No activities yet",
    noRoutineBody: (name: string) =>
      `Add ${name}'s meals, walks and medicine from Home whenever you're ready.`,
    goHome: (name: string) => `Go to ${name}'s home`,
  },

  routineSetup: {
    preparing: (name: string) => `Preparing suggestions for ${name}...`,
    title: (name: string) => `Let's set up ${name}'s routine`,
    subtitle: (name: string) =>
      `We suggest these care activities based on ${name}'s profile. Select what works for you.`,
    itemLabel: (title: string, time: string) => `${title} at ${time}`,
    addSelected: (n: number) => `Add selected (${n})`,
    repeat: {
      daily: "Daily",
      once: "Once",
      weekly: "Weekly",
      repeating: "Repeating",
    },
  },

  care: {
    types: CARE_TYPES,
    activity: "Activity",
    status: {
      overdue: "Overdue",
      snoozed: "Snoozed",
      moved: "Moved",
      done: "Done",
      skipped: "Skipped",
      missed: "Missed",
    },
    /** A missed activity, for screen readers. */
    missedLabel: "Missed: not marked done or skipped in time",
    noReminder: "No reminder",
    completed: "Completed",
    markComplete: "Mark as complete",
    newActivity: "New Activity",
    activityType: "Activity Type",
    activityTypeHint: "Choose what your pet needs",
    title: "Title",
    titleHint: "Add a short description (optional)",
    titlePlaceholder: "e.g. Breakfast, Evening walk…",
    time: "Time",
    timeHint: "When should it happen?",
    repeat: "Repeat",
    repeatHint: "How often should we do this?",
    repeatOptions: {
      daily: "Daily",
      weekdays: "Weekdays",
      once: "Once",
    },
    reminder: "Reminder",
    reminderHint: "Get notified when it's time",
    headsUp: "Early heads-up",
    optional: "Optional",
    headsUpExplain: "An extra notification before it's time",
    noRemindersTitle: "No reminders for this activity",
    noRemindersBody: "You won't get notified when it's due.",
    selectDays: "Select days",
    selectDaysBody: "Pick at least one day of the week.",
    createFailed: "Failed to create care plan. Try again.",
    // Editing one occurrence
    editActivity: "Edit Activity",
    thisOneOnly: "Changes apply to this one only",
    oneTime: "One-time",
    everyDay: "Every day",
    /** Sunday = 0: "Every Mon, Wed". */
    everyWeekdays: (days: number[]) => `Every ${days.map((d) => WEEKDAYS_SHORT[d]).join(", ")}`,
    everyNDays: (n: number) => `Every ${n} days`,
    deleteActivity: "Delete this activity",
    removesOnlyThis: "Removes only this one",
    removesFromSchedule: "Removes it from your schedule",
    when: "When",
    moveJustThis: "Move just this one",
    pickNewTime: "Pick a new day or time",
    day: "Day",
    backTo: (slot: string) => `Back to ${slot}`,
    moveBackTo: (slot: string) => `Move back to ${slot}`,
    justThisOne: "Just for this one",
    whenToNotify: "When to notify you",
    noReminderThisOne: "No reminder for this one",
    noReminderThisOneBody: "You won't get a notification for it.",
    /** The tag on an activity the owner has just added, for a few seconds. */
    newTag: "New",
    cantEdit: "Can't edit this activity",
    cantEditBody: "It was completed, skipped or deleted in the meantime.",
    saveFailed: "Failed to save your changes. Try again.",
    deleteTitle: "Delete this activity?",
    deleteRepeating: (title: string, when: string) =>
      `${title} ${when} will be removed. Your other ${title} activities stay as they are.`,
    deleteOnce: (title: string, when: string) => `${title} ${when} will be removed from your schedule.`,
    /** "today at 8:00 PM", "tomorrow at 8:00 AM", "Tue, Oct 6 at 8:00 AM". */
    slot: (day: "today" | "tomorrow" | null, date: string, time: string) =>
      `${day ?? date} at ${time}`,
    // The time and day steppers
    earlier: (minutes: number) => `${minutes} minutes earlier`,
    later: (minutes: number) => `${minutes} minutes later`,
    timeLabel: (time: string) => `Time, ${time}`,
    timeHintPicker: "Opens a picker to choose an exact time",
    dayBefore: "Day before",
    dayAfter: "Day after",
    dayLabel: (day: string) => `Day, ${day}`,
    dayHintPicker: "Opens a picker to choose a day",
    // Heads-up
    remindMe: "Remind me",
    noHeadsUp: "No heads-up",
    none: "None",
    suggested: "Suggested",
    leadSuggested: (lead: string) => `${lead}, suggested`,
    /** Read out for a heads-up choice: "10 min before, at 7:50 AM". */
    leadAt: (lead: string, time: string) => `${lead}, at ${time}`,
    remindMeAt: (time: string) => `Remind me at ${time}`,
    /** What a heads-up gives the owner time to do. */
    prep: (type: CareType, minutes: number): string => {
      switch (type) {
        case "feeding":
          return "get the food ready";
        case "medication":
          return "find the dose and a treat to hide it in";
        case "exercise":
          return "wrap up and get ready to go";
        case "grooming":
          return "set out the brush, towels and shampoo";
        case "appointment":
          return minutes >= ONE_DAY
            ? "prepare, since some visits need fasting or a sample"
            : "get the carrier and records and head out";
        default:
          return "get ready";
      }
    },
    remindedWhenDue: "You'll be reminded when it's time",
    remindedAt: (time: string) => `You'll be reminded at ${time}`,
    headsUpTip: (lead: number, prep: string) =>
      `Tip: a heads-up ${leadTime(lead)} before gives you time to ${prep}.`,
    headsUpThenReminder: (lead: number) => `Heads-up ${leadTime(lead)} before, then your reminder`,
    /** "Heads-up at 7:45 AM, then your reminder at 8:00 AM". */
    headsUpAtThenReminder: (when: string, time: string) =>
      `Heads-up ${when}, then your reminder at ${time}`,
    givesTimeTo: (prep: string) => `Gives you time to ${prep}.`,
    /** When the heads-up goes out: "at 7:45 AM". */
    headsUpAt: (time: string) => `at ${time}`,
    headsUpNightBefore: (time: string) => `at ${time} the night before`,
    headsUpDayBefore: (time: string) => `the day before at ${time}`,
  },

  datePicker: {
    selectDate: "Select date",
    selectEndDate: "Select end date",
    tapLastDay: "Tap the last day of the range",
    tapDay: "Tap a day, or two for a range",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    today: "Today",
    applyRange: "Apply range",
    applyDate: "Apply date",
  },

  photo: {
    addPhoto: "Add Photo",
    recognizeHint: "Help us recognize your pet",
    takePhoto: "Take Photo",
    useCamera: "Use your camera",
    chooseFromGallery: "Choose from Gallery",
    pickExisting: "Pick a photo you already have",
    cameraNeeded: "Camera access needed",
    cameraNeededBody: "Please enable camera access in your device settings.",
    photosNeeded: "Photo access needed",
    photosNeededBody: "Please enable photo library access in your device settings.",
    uploadFailed: "Upload failed",
    uploadFailedBody: "Could not upload the image. Please try again.",
    tooLargeTitle: "Photo too large",
    tooLargeBody: (mb: number) =>
      `This photo is still over ${mb} MB after shrinking it, so it can't be uploaded. Please choose another one.`,
    stages: {
      reading: "Preparing…",
      uploading: "Uploading…",
      finalizing: "Finishing…",
      done: "Done!",
    },
  },

  editName: {
    title: "Edit name",
    subtitle: "How Petto greets you",
    yourName: "Your name",
    shownOnAccount: "Shown on your account",
    firstName: "First name",
    lastName: "Last name",
    lastNamePlaceholder: "Last name (optional)",
    firstNameRequired: "Enter at least your first name.",
  },

  /** What a pet is: its type, sex, energy and age. Saved values stay in English; these are how they read. */
  petFacts: {
    species: {
      dog: "Dog",
      cat: "Cat",
      bird: "Bird",
      fish: "Fish",
      rabbit: "Rabbit",
      hamster: "Hamster",
      "guinea pig": "Guinea Pig",
      turtle: "Turtle",
      snake: "Snake",
      lizard: "Lizard",
      frog: "Frog",
      parrot: "Parrot",
      ferret: "Ferret",
      chinchilla: "Chinchilla",
      hedgehog: "Hedgehog",
      horse: "Horse",
      pig: "Pig",
      goat: "Goat",
      chicken: "Chicken",
      duck: "Duck",
      reptile: "Reptile",
      other: "Other",
    } as Record<string, string>,
    sex: {
      male: "Male",
      female: "Female",
    } as Record<string, string>,
    activity: {
      low: "Low",
      moderate: "Moderate",
      high: "High",
    } as Record<string, string>,
    /** The review screen's friendlier words for the same levels. */
    activityDescribed: {
      low: "Calm",
      moderate: "Active",
      high: "Very active",
    } as Record<string, string>,
    grooming: {
      none: "None",
      weekly: "Weekly",
      biweekly: "Biweekly",
      monthly: "Monthly",
    } as Record<string, string>,
    ageMonths: (n: number) => englishCount(n, "1 month", "# months"),
    ageYears: (n: number) => englishCount(n, "1 year", "# years"),
    ageWeeks: (n: number) => englishCount(n, "1 week", "# weeks"),
    /** "12 years, 7 months". */
    ageYearsMonths: (years: number, months: number) =>
      `${englishCount(years, "1 year", "# years")}, ${englishCount(months, "1 month", "# months")}`,
    /** An estimated age: "About 6–10 months", "Up to 2 months", "About 3 months". */
    ageAboutMonths: (min: number, max: number) =>
      min === max
        ? `About ${englishCount(max, "1 month", "# months")}`
        : min === 0
          ? `Up to ${englishCount(max, "1 month", "# months")}`
          : `About ${min}–${max} months`,
    ageAboutYears: (min: number, max: number) =>
      min === max ? `About ${englishCount(max, "1 year", "# years")}` : `About ${min}–${max} years`,
    /** "About 6 months to 2 years". */
    ageAboutMonthsToYears: (months: number, years: number) =>
      `About ${englishCount(months, "1 month", "# months")} to ${englishCount(years, "1 year", "# years")}`,
    estimated: (age: string) => `${age} (estimated)`,
    /** Where a pet is in its life: context for the owner, not a diagnosis. */
    stages: {
      puppy: "Puppy",
      kitten: "Kitten",
      baby: "Baby",
      young: "Young adult",
      adult: "Adult",
      senior: "Senior",
    },
  },

  reminders: {
    promptTitle: (name: string) => `Get reminders for ${name}?`,
    promptBody: (name: string) =>
      `We'll let you know when it's time to feed ${name}, head out for a walk, or give medication, even when PETTO is closed.`,
    notNow: "Not now",
    turnOn: "Turn on",
    /** Android: asking for "Alarms & reminders", so reminders ring on the minute. */
    exactTitle: "Ring reminders right on time?",
    exactBody:
      "To ring each reminder on the minute, even while your phone sleeps, Android needs PETTO allowed under \"Alarms & reminders\". Without it, a reminder can arrive a few minutes late.",
    openSettings: "Open settings",
    /** The Settings row offering it until it's allowed. */
    onTimeLabel: "Reminders on time",
    onTimeAllow: "Allow",
    channelName: "Care reminders",
    channelDescription:
      "Feeding, walks, medication and appointments when they're due, and any heads-ups you set",
    // The push itself, worded on the server.
    yourPet: "your pet",
    due: (type: CareType, pet: string, activity: string): string => {
      switch (type) {
        case "feeding":
          return `Time to feed ${pet}`;
        case "medication":
          return `Time for ${pet}'s medication`;
        case "exercise":
          return isWalk(activity) ? `Time to walk ${pet}` : `Time for ${pet}'s exercise`;
        case "grooming":
          return `Grooming time for ${pet}`;
        case "appointment":
          return `Time for ${pet}'s appointment`;
        default:
          return `Reminder for ${pet}`;
      }
    },
    /** `when` comes from `inMinutes` or `tomorrow`. */
    headsUp: (type: CareType, pet: string, activity: string, when: string): string => {
      switch (type) {
        case "feeding":
          return `${pet}'s mealtime is ${when}`;
        case "medication":
          return `${pet}'s medication is due ${when}`;
        case "exercise":
          return isWalk(activity) ? `${pet}'s walk is ${when}` : `${pet}'s exercise is ${when}`;
        case "grooming":
          return `${pet}'s grooming is ${when}`;
        case "appointment":
          return `${pet}'s appointment is ${when}`;
        default:
          return `Coming up for ${pet} ${when}`;
      }
    },
    inMinutes: (minutes: number) => `in ${leadTime(minutes)}`,
    tomorrow: "tomorrow",
    tip: (type: CareType, activity: string): string | null => {
      switch (type) {
        case "feeding":
          return "Get the food ready";
        case "medication":
          return "Have the dose ready";
        case "exercise":
          return isWalk(activity) ? "Grab the leash" : "Get ready to play";
        case "grooming":
          return "Get the supplies ready";
        case "appointment":
          return "Leave in time to get there";
        default:
          return null;
      }
    },
    /** "Breakfast · 8:00 AM". */
    dueBody: (activity: string, time: string) => `${activity} · ${time}`,
    tomorrowBody: (activity: string, time: string) => `${activity} · tomorrow at ${time}`,
    atBody: (activity: string, time: string) => `${activity} at ${time}`,
    /** Joins the body and the tip: "Evening walk at 6:00 PM · Grab the leash". */
    withTip: (body: string, tip: string) => `${body} · ${tip}`,
  },

  /** The Health Records screen, and the vet documents in Add a pet. */
  healthRecords: {
    /** Written by the server, in the owner's language. */
    serverCopy: {
      vaccineDue: (vaccine: string) => `${vaccine} due`,
      // A vaccination or a vet visit that's itself still ahead.
      vaccination: (vaccine: string) => `${vaccine} vaccination`,
      vetVisit: (clinic: string | null) => (clinic ? `Vet visit at ${clinic}` : "Vet visit"),
      spayNeuter: "Spay or neuter surgery",
      // A course of medicine: the activity is the medicine's name; its first day when only that's known.
      medicineCourse: (name: string) => name,
      medicineStart: (name: string) => `Start ${name}`,
      followUpVisit: (clinic: string | null) => (clinic ? `Follow-up visit at ${clinic}` : "Vet follow-up visit"),
      instructionsLabel: "Instructions (from document)",
      clinicLabel: "Clinic",
    },
    upload: {
      title: "Vet papers (optional)",
      hint: "Vaccine cards, vet notes, test papers",
      add: "Add vet papers",
      addMore: "Add another document",
      limits: (max: number, mb: number) => `Photos or PDFs · up to ${max}, ${mb} MB each`,
      countLabel: (n: number, max: number) => `${n} of ${max} documents`,
      privacy: "Documents are stored privately and only used to build your pet's profile and records.",
      sourceTitle: "Add vet papers",
      sourceSubtitle: "A photo of the page, or a PDF",
      sources: {
        camera: "Take a photo",
        cameraHint: "Photograph a page, flat and in good light",
        gallery: "Choose from photos",
        galleryHint: "Pictures of documents you already took",
        files: "Choose a file",
        filesHint: "A PDF or picture from your files",
      },
      status: {
        preparing: "Getting it ready…",
        uploading: (percent: number) => `Uploading… ${percent}%`,
        done: "Uploaded",
      },
      errors: {
        offline: "You're offline. Your other files and text are safe; tap Retry when you're back online.",
        too_large: (mb: number) => `This file is over ${mb} MB. A photo of the page works just as well.`,
        unsupported_type: "Only photos and PDF files can be added.",
        too_many: (max: number) => `A pet can have up to ${max} documents.`,
        invalid_file: "This file couldn't be added. Try a photo of the page instead.",
        failed: "This one didn't upload. Tap Retry to try again.",
      },
      retry: "Retry",
      retryLabel: (name: string) => `Retry uploading ${name}`,
      removeLabel: (name: string) => `Remove ${name}`,
      waiting: "Waiting for your documents to finish uploading…",
      limitTitle: "That's the limit",
      cantAddTitle: "Couldn't add this file",
    },
    limits: {
      dailyTitle: "That's enough reading for today",
      dailyBody:
        "PETTO reads up to 20 documents a day. You can carry on without them now, and add them to the health record later.",
      continueWithout: "Continue without documents",
    },
    offline: {
      title: "You're offline",
      body: "This needs an internet connection. Check your connection and try again.",
    },
    loading: {
      readingDocuments: (n: number, total: number) =>
        total === 1 ? "Reading your document…" : `Reading your documents… (${n} of ${total})`,
      readingDescription: "Reading your description…",
      checkingAnswers: "Checking your answers…",
      puttingTogether: "Putting it all together…",
    },
    /** Vet documents added to a pet that already exists (Health Records → Add documents). */
    addDocuments: {
      title: "Add documents",
      addFirst: "Add vet documents",
      intro: (name: string) =>
        `Add ${name}'s vaccine cards, vet notes or prescriptions. PETTO reads them and shows you what it found.`,
      read: "Read documents",
      reviewFirstTitle: "You check everything first",
      reviewFirstBody: "Nothing is added to the health record, the profile or the reminders until you confirm it.",
      reviewIntro: "Here's what your documents say. Untick or change anything that isn't right.",
      profileHint: "Your documents say something about these. Choose what to keep.",
      documentAdds: "Your document gives this. Add it?",
      leaveEmpty: "Leave it empty",
      notSet: "Not set",
      fieldLabels: {
        name: "Name",
        species: "Species",
        breed: "Breed",
        birthdate: "Date of birth",
        sex: "Sex",
        weightKg: "Weight",
        activityLevel: "Activity level",
        diet: "Diet",
        allergies: "Allergies",
        notes: "Notes",
      },
      save: "Add to health record",
      nothingNew:
        "We didn't find anything new in these documents. They'll still be kept in the health record.",
      readFailed: "We couldn't read these documents. Please try again in a moment.",
      saveFailed: "We couldn't save this. Please try again.",
      reminderInPast: "One of the reminders is on a day that has passed. Change its date or untick it.",
      limitTitle: "That's all for today",
      dailyLimit: (n: number) => `PETTO reads up to ${n} documents a day. Please try again tomorrow.`,
    },
    sections: {
      profile: "Profile",
      health: "Health record",
      reminders: "Reminders",
    },
    review: {
      filledFromDocuments: "Filled in from your documents",
      bornOn: (date: string, age: string) => `born ${date} (${age})`,
      ageMismatchTitle: "Is this document for this pet?",
      ageMismatchBody: (estimate: string, documentText: string) =>
        `Your description suggests ${estimate.toLowerCase()}, but the document says ${documentText}.`,
      useDocumentDate: (documentText: string) => `Use the document: ${documentText}`,
      keepEstimate: (estimate: string) => `Keep the estimate: ${estimate.toLowerCase()}`,
      estimateReplaced: (estimate: string) => `Your document gives the exact date (instead of ${estimate.toLowerCase()}).`,
      healthHint: "Read from your papers. Untick anything that isn't right.",
      remindersHint: "Ticked reminders are added to your pet's care.",
      fromDocument: (name: string) => `From ${name}`,
      viewSource: (name: string) => `View the original, ${name}`,
      aDocument: "your document",
      pleaseCheck: "Please check",
      pleaseCheckReason: (reason: string) => `Please check: ${reason}`,
      changedFrom: (value: string) => `Updated from your document (was ${value}).`,
      undo: "Undo",
      conflict: "Your document says something different. Which is right?",
      keepYours: (value: string) => `Keep ${value}`,
      useDocument: (value: string) => `Use ${value}`,
      pickOne: "Your documents don't agree. Which is right?",
      include: (kind: string, title: string) => `Include ${kind}: ${title}`,
      includeReminder: (title: string) => `Add reminder: ${title}`,
      editItem: (title: string) => `Edit ${title}`,
      asWritten: "Copied as written on the document",
      writtenAs: (field: string, raw: string) => `${field}: written as "${raw}"`,
      addDateYourself: "We couldn't tell the exact day. Tap Edit to add it.",
      pickDate: "This date could be read two ways. Which is it?",
      pickDateFirst: "Pick the date first",
      reminderWhen: (date: string, times: string[]) => `${date} · ${times.join(", ")}`,
      repeats: "Every day",
      repeatsUntil: (date: string) => `Every day until ${date}`,
      timesSuggested: "Times are a suggestion: check them against the instructions.",
      editReminder: "Edit reminder",
      reminderTitle: "Name",
      reminderDate: "Date",
      reminderTime: (n: number, total: number) => (total === 1 ? "Time" : `Time ${n}`),
      couldntRead: (n: number) => (n === 1 ? "We couldn't read this one" : `We couldn't read ${n} documents`),
      couldntReadAll: "We couldn't read your documents",
      couldntReadHint: "Everything else is here. You can add their details to the health record yourself later.",
      descriptionFailed: "We couldn't read your description, so these details come from your documents.",
      nothingFound:
        "We didn't find any health details in your documents. They'll still be kept in the health record.",
    },
    reasons: {
      low_confidence: "hard to read on the page",
      ambiguous_date: "this date could be read two ways",
      two_digit_year: "the year is written with two digits",
      date_mismatch: "check this date against the page",
      unreadable_parts: "part of the page couldn't be read",
      documents_disagree: "your documents don't agree",
      not_verbatim: "check these instructions against the page",
      past_date: "this date has passed",
      far_future: "this date is unusually far ahead",
      age_mismatch: "this age doesn't match the one described",
      implausible_date: "a date on the document can't be right for this pet",
    },
    dateFields: {
      dateGiven: "Given on",
      nextDue: "Next due",
      startDate: "Started on",
      date: "Date",
      followUpDate: "Follow-up",
    },
    kinds: {
      vaccination: "Vaccination",
      medication: "Medicine",
      allergy: "Allergy",
      condition: "Condition",
      vet_visit: "Vet visit",
      vet_contact: "Vet contact",
      microchip: "Microchip",
      spay_neuter: "Spayed or neutered",
    },
    fields: {
      vaccineName: "Vaccine",
      dateGiven: "Given on",
      nextDue: "Next due",
      clinic: "Clinic",
      medicineName: "Medicine",
      instructions: "Instructions, as written",
      startDate: "Started on",
      endDate: "Ends on",
      name: "Name",
      notes: "Notes",
      visitDate: "Date",
      reason: "Reason",
      followUp: "Follow-up visit",
      vetName: "Vet",
      phone: "Phone",
      address: "Address",
      chipNumber: "Microchip number",
      spayed: "Spayed or neutered?",
      spayDate: "Date",
      yes: "Yes",
      no: "No",
      spayedYes: "Spayed or neutered",
      spayedNo: "Not spayed or neutered",
    },
    given: (date: string) => `Given ${date}`,
    due: (date: string) => `Due ${date}`,
    wasDue: (date: string) => `Was due ${date}`,
    started: (date: string) => `Started ${date}`,
    followUpOn: (date: string) => `Follow-up ${date}`,
    entrySheet: {
      addTitle: "Add to the health record",
      editTitle: "Edit",
      kindTitle: "What would you like to add?",
      medicineNote:
        "Write the instructions exactly as your vet gave them. PETTO never suggests or changes a dose.",
      nameNeeded: "Please fill in the name first.",
    },
    viewer: {
      failedTitle: "Couldn't open the document",
      failedBody: "Check your connection and try again.",
    },
    /** The health record as a PDF, from the Health Records header. */
    report: {
      export: "Export as PDF",
      preparing: "Preparing the PDF…",
      failed: "The PDF couldn't be made. Please try again.",
      needsUpdate: "Update PETTO to export the health record as a PDF.",
      shareTitle: (name: string) => `${name}'s health record`,
      fileName: (name: string) => `${name} - Health record`,
      documentTitle: "Health record",
      issuedOn: (date: string) => `Issued ${date}`,
      reference: "Reference",
      identity: "Pet identity",
      species: "Species",
      breed: "Breed",
      sex: "Sex",
      born: "Born",
      age: "Age",
      weight: "Weight",
      weightKg: (kg: string) => `${kg} kg`,
      microchip: "Microchip",
      neutered: "Spayed or neutered",
      yes: "Yes",
      no: "No",
      owner: "Owner",
      notRecorded: "Not recorded",
      overview: "At a glance",
      nextDue: "Next due",
      nothingDue: "Nothing due",
      medicines: "Medicines",
      allergiesConditions: "Allergies and conditions",
      vetContact: "Vet contact",
      vaccine: "Vaccine",
      given: "Given",
      nextDose: "Next dose",
      clinic: "Clinic",
      status: "Status",
      date: "Date",
      reason: "Reason",
      followUp: "Follow-up",
      notes: "Notes",
      medicine: "Medicine",
      instructions: "Instructions",
      period: "Period",
      phone: "Phone",
      address: "Address",
      vet: "Vet",
      fromDocument: "From a document",
      none: "Nothing recorded.",
      vetStamp: "Veterinarian's stamp and signature",
      disclaimer:
        "This record was kept by the owner in PETTO and includes information read from their vet documents. It is a summary, not a veterinary certificate.",
      generatedBy: "Generated with PETTO",
    },
    screen: {
      title: "Health Records",
      noPet: "Add a pet to start their health record.",
      emptyTitle: (name: string) => `${name}'s health record`,
      emptyBody: "Vaccines, medicines, allergies and vet visits will show here. Tap Add to start it.",
      healthCard: "Health card",
      profileAllergies: "Allergies (from the profile)",
      emptyHealthCard: "No allergies, conditions, medicines or vet details yet.",
      vaccinations: "Vaccinations",
      emptyVaccinations: "No vaccinations recorded yet.",
      vetVisits: "Vet visits",
      emptyVisits: "No vet visits recorded yet.",
      documents: "Documents",
      emptyDocuments: "Vaccine cards, vet notes, prescriptions: PETTO reads them for you.",
      add: "Add",
      addTo: (section: string) => `Add to ${section}`,
      editHint: "Opens it to edit",
      fromDocument: "From document",
      openSource: "From document. Opens the original",
      remindMe: "Remind me",
      reminderOn: (date: string) => `Reminder on ${date}`,
      openDocument: (name: string) => `Open ${name}`,
      documentHint: "Touch and hold to delete",
      deleteDocumentLabel: (name: string) => `Delete ${name}`,
      deleteDocumentTitle: "Delete this document?",
      deleteDocumentBody: (name: string) =>
        `${name} will be deleted for good. What was read from it stays in the health record.`,
      deleteEntryTitle: "Delete this entry?",
      deleteEntryBody: "It will be removed from the health record.",
      reminderLeftTitle: (n: number): string => (n === 1 ? "Remove its reminder too?" : "Remove its reminders too?"),
      reminderLeftBody: (n: number): string =>
        n === 1 ? "This entry had a reminder in your pet's care." : `This entry had ${n} reminders in your pet's care.`,
      dateMovedTitle: "The date changed",
      dateMovedBody:
        "The reminder is still set for the old date. Remove it? You can tap Remind me again for the new one.",
      keepReminder: "Keep it",
      removeReminder: "Remove",
      saveFailed: "Something went wrong. Please try again.",
      // The overview at the top.
      statVaccines: "Vaccines",
      statVisits: "Vet visits",
      statDocuments: "Documents",
      comingUp: "Coming up",
      allClear: "Nothing due soon",
      allClearBody: "The next vaccine or vet follow-up will show here.",
      startBody: "Add a vaccine, a vet visit or a medicine, and what's due next will show here.",
      followUp: "Vet follow-up",
      dueToday: "Due today",
      dueTomorrow: "Due tomorrow",
      dueInDays: (days: number) => `Due in ${days} days`,
      overdueByDays: (days: number) => englishCount(days, "1 day overdue", "# days overdue"),
      quickAdd: "Quick add",
      more: "More",
      // A vaccine's latest dose, by its next due date.
      upToDate: "Up to date",
      dueSoon: "Due soon",
      overdue: "Overdue",
      addFirstVaccination: "Add the first vaccination",
      addFirstVisit: "Add the first vet visit",
      addFirstCard: "Add allergies, medicines or vet details",
    },
  },

  /** Titles of the starter routine's activities (src/server/care/species-care.ts). */
  suggestions: {
    breakfast: "Breakfast",
    lunch: "Lunch",
    dinner: "Dinner",
    morningWalk: "Morning walk",
    middayWalk: "Midday walk",
    eveningWalk: "Evening walk",
    trainingSession: "Training session",
    playSession: "Play session",
    playTime: "Play time",
    playAttention: "Play & attention",
    brushing: "Brushing",
    teethBrushing: "Teeth brushing",
    nailTrim: "Nail trim",
    bath: "Bath",
    earCheck: "Ear cleaning",
    fleaTickCheck: "Flea & tick check",
    healthCheck: "Health check",
    weighIn: "Weigh-in",
    morningFeed: "Morning feed",
    eveningFeed: "Evening feed",
    morningFeeding: "Morning feeding",
    eveningFeeding: "Evening feeding",
    feeding: "Feeding",
    freshWater: "Fresh water",
    waterCheck: "Water check",
    litterBoxClean: "Litter box clean",
    litterDeepClean: "Litter box full change",
    freshVegetables: "Fresh vegetables",
    outOfCageTime: "Time out of the cage",
    bedtimeCageCover: "Bedtime: cover the cage",
    birdBath: "Bath time",
    foragingTraining: "Foraging & training",
    cageCleaning: "Cage cleaning",
    tankCheck: "Tank check",
    partialWaterChange: "Partial water change",
    waterTest: "Water test",
    filterClean: "Filter cleaning",
    morningHay: "Morning hay & pellets",
    hayFeeding: "Hay feeding",
    eveningVegetables: "Evening vegetables",
    morningVeggies: "Morning veggies & pellets",
    eveningHayVeggies: "Evening hay & veggies",
    pelletsHay: "Pellets & hay",
    freeRoam: "Free roam time",
    floorTime: "Floor time",
    cageSpotClean: "Cage spot clean",
    cageDeepClean: "Cage deep clean",
    enclosureCheck: "Temperature & humidity check",
    spotClean: "Spot clean",
    enclosureDeepClean: "Enclosure deep clean",
    freshGreens: "Fresh greens",
    insectFeeding: "Insect feeding",
    warmBath: "Warm bath",
    mistingFreshWater: "Misting & fresh water",
    beddingClean: "Bedding wash",
    dustBath: "Dust bath",
    wheelSpotClean: "Wheel & cage spot clean",
    hoofPicking: "Hoof picking",
    turnout: "Turnout & exercise",
    muckOut: "Muck out the stall",
    groomingSession: "Grooming",
    farrierVisit: "Farrier visit",
    outdoorRooting: "Outdoor rooting time",
    skinCare: "Skin care & brushing",
    hoofTrim: "Hoof trim",
    browseTime: "Browsing & pasture time",
    stallCleaning: "Shelter cleaning",
    mineralCheck: "Mineral top-up",
    openCoop: "Open the coop",
    closeCoop: "Lock up for the night",
    collectEggs: "Collect eggs",
    scratchTreats: "Scratch & treats",
    coopClean: "Coop cleaning",
    poolRefresh: "Pool refresh",
    shelterClean: "Shelter cleaning",
    habitatClean: "Habitat cleaning",
    medication: "Medication",
  },

  /** The short notes at the top of the screen after a main action: a few words, one line. */
  toast: {
    dismissHint: "Tap to dismiss",
    activityAdded: "Activity added",
    activityAddFailed: "Couldn't add activity",
    activityUpdated: "Activity updated",
    activityUpdateFailed: "Couldn't update activity",
    /** Edited after it was done, skipped or deleted elsewhere. */
    activityGone: "Already done or removed",
    activityDeleted: "Activity deleted",
    activityDeleteFailed: "Couldn't delete activity",
    chatCleared: "Chat cleared",
    chatClearFailed: "Couldn't clear chat",
    /** Another pet picked: Home, the assistant and health records now show it. */
    petSwitched: (name: string) => `Switched to ${name}`,
    petSaved: "Profile updated",
    petSaveFailed: "Couldn't save changes",
    petDeleted: "Pet deleted",
    petDeleteFailed: "Couldn't delete pet",
    offline: "You're offline",
  },

  offline: {
    /** The small banner while the device has no connection. */
    banner: "You're offline. Your changes will sync later.",
    /** The banner while queued Done/Skip taps are being sent. */
    syncing: "Back online, syncing…",
    needsConnectionTitle: "You're offline",
    needsConnectionBody: "This needs a connection. You can still mark activities done or skip them.",
    noPetsTitle: "You're offline",
    noPetsBody: "Connect to the internet to load your pets. After that, PETTO works offline too.",
    noDayBody: "Connect to the internet to load this pet's day. After that, it stays here offline.",
    historyOffline: "History needs a connection. What you mark on Home syncs when you're back online.",
    assistantOffline: "The assistant needs a connection.",
  },

  /** PETTO Plus: the paywall, the purchase, Manage subscription and the plan card. */
  plus: {
    name: "PETTO Plus",
    /** The small mark on what Plus adds. */
    badge: "Plus",
    /** For screen readers, on a control that's part of Plus: "Export PDF, part of Plus". */
    withPlus: (label: string) => `${label}, part of Plus`,
    seePlus: "See Plus",
    upgrade: "Upgrade to Plus",
    /** The list prices in US dollars, shown when the store's own can't load (src/utils/plus-prices.ts). */
    price: (amount: number) => `$${amount.toFixed(2)}`,

    paywall: {
      title: "PETTO Plus",
      subtitle: "More room for every pet you care for",
      close: "Close Plus",
      /** Why the owner is here, when a limit brought them. */
      reasons: {
        pets: (free: number, plus: number) =>
          `The free plan holds ${englishCount(free, "1 pet", "# pets")}. With Plus, add up to ${plus}.`,
        assistantMessagesPerDay: (free: number, plus: number) =>
          `That's today's ${free} free messages. Plus gives you ${plus} a day.`,
        documentsPerPet: (free: number, plus: number) =>
          `The free plan keeps ${free} documents per pet. Plus keeps up to ${plus}.`,
        documentReadsPerDay: (free: number, plus: number) =>
          `The free plan reads ${free} documents a day. Plus reads up to ${plus}.`,
        healthReportExport: () => "Sharing the health record as a PDF is part of Plus.",
      },
      benefitsTitle: "What Plus adds",
      benefits: {
        pets: (n: number) => `Up to ${n} pets`,
        petsDetail: (free: number) => `The free plan holds ${englishCount(free, "1 pet", "# pets")}`,
        assistant: (n: number) => `${n} assistant messages a day`,
        assistantDetail: (free: number) => `Instead of ${free}`,
        documents: (perPet: number) => `${perPet} vet documents per pet`,
        documentsDetail: (reads: number) => `And up to ${reads} read for you each day`,
        pdf: "Health record as a PDF",
        pdfDetail: "To share with a vet, a sitter or a kennel",
      },
      alwaysFreeTitle: "Always free",
      alwaysFreeBody:
        "Care plans, reminders, snooze, Done and Skip, History and your health records stay free on every plan.",
      choosePlan: "Choose your plan",
      annual: "Annual",
      monthly: "Monthly",
      perMonth: (price: string) => `${price}/month`,
      perYear: (price: string) => `${price}/year`,
      save: (percent: number) => `Save ${percent}%`,
      freeTrial: (days: number) => `${days}-day free trial`,
      startTrial: "Start free trial",
      subscribe: "Subscribe",
      renewalTrial: (days: number, price: string) =>
        `Free for ${days} days, then ${price} a year. Cancel before the trial ends and you won't be charged.`,
      renewalAnnual: (price: string) => `${price} a year. Renews automatically until you cancel.`,
      renewalMonthly: (price: string) => `${price} a month. Renews automatically until you cancel.`,
      restore: "Restore purchases",
      mockTitle: "Test purchase",
      mockBody: "Development build: no payment is taken. Plus goes through the real pipeline.",
    },

    /** The full-screen Plus page. */
    screen: {
      headline: "More room for every pet",
      intro: "Plus gives your whole pack more of the assistant, more vet papers, and a health record you can share.",
      compareTitle: "Free and Plus, side by side",
      free: "Free",
      plus: "Plus",
      included: "Included",
      notIncluded: "Not included",
      compare: {
        pets: "Pets",
        assistant: "Assistant messages a day",
        documents: "Vet documents per pet",
        reads: "Documents read a day",
        pdf: "Health record as a PDF",
        care: "Care plans and reminders",
      },
      /** For screen readers, one row of the comparison. */
      compareRow: (feature: string, free: string, plus: string) => `${feature}: Free, ${free}. Plus, ${plus}.`,
      perYearShort: "per year",
      perMonthShort: "per month",
      bestValue: "Best value",
      billedYearly: (perMonth: string) => `Just ${perMonth} a month, billed once a year`,
      billedMonthly: "Billed every month",
      saveLong: (percent: number) => `Save ${percent}% compared with monthly`,
      everythingInPlus: "Everything in Plus",
      cancelAnytime: "Cancel anytime",
      noCommitment: "No long commitment",
      trialTitle: "How your free trial works",
      payTitle: "How you'll pay",
      today: "Today",
      anytime: "Anytime",
      trialToday: "Plus unlocks",
      trialTodayBody: "Nothing to pay today.",
      trialEnds: "Your trial ends",
      trialEndsBody: (price: string) => `Then ${price} for the year, unless you cancel before.`,
      payToday: (price: string) => `You pay ${price}`,
      payTodayBody: "Plus unlocks straight away.",
      everyYear: "Every year",
      everyMonth: "Every month",
      renewsBody: (price: string) => `Renews at ${price} until you cancel.`,
      cancelTitle: "Cancel in a few taps",
      cancelBody: "From Account → Manage subscription. Your pets and reminders always stay.",
      ctaNoteTrial: (days: number, price: string) => `${days} days free, then ${price}/year. Cancel anytime.`,
      ctaNoteAnnual: (price: string) => `${price}/year. Cancel anytime.`,
      ctaNoteMonthly: (price: string) => `${price}/month. Cancel anytime.`,
      restore: "Restore",
      /** Under what Plus adds: what never needs it. */
      careStaysFree: "Care plans and reminders stay free, always.",
      /** For screen readers, the dots between the two Plus screens. */
      stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
    },

    /** The card under a reply about PETTO Plus. */
    chatCard: {
      detail: "More room for all your pets",
      seePlans: "See plans and prices",
      activeTitle: "You have PETTO Plus",
      /** The two prices, as the store writes them. */
      prices: (annual: string, monthly: string) => `${annual} a year or ${monthly} a month`,
    },
    flow: {
      submitting: "One moment…",
      activatingTitle: "Activating Plus…",
      activatingBody: "This takes a few seconds.",
      updatingTitle: "Updating your plan…",
      welcomeTitle: "Welcome to Plus",
      welcomeTrial: (date: string) => `Your free trial runs until ${date}. Everything Plus adds is ready now.`,
      welcome: (date: string) => `Plus renews on ${date}. Everything it adds is ready now.`,
      continue: "Continue",
      slowTitle: "Taking longer than usual",
      slowBody: "Your change is on its way. Check again in a moment; it will also show on your Account.",
      checkAgain: "Check again",
      failedTitle: "Plus isn't active yet",
      failedOffline: "Check your connection and try again. Nothing was charged.",
      failedUnavailable: "Something got in the way. Please try again in a moment. Nothing was charged.",
      failedNotApplied: "We couldn't activate Plus this time. Nothing was charged.",
      restoreTitle: "Restore purchases",
      restoredPlus: (date: string) => `Your Plus subscription is active until ${date}.`,
      restoredNone: "There's no Plus subscription on this account. If you bought one with another account, sign in with it.",
      resetTitle: "Back to Free",
      resetBody: "Your plan is Free again. Your pets, plans and reminders are all still here.",
    },

    manage: {
      title: "Manage subscription",
      currentPlan: "Current plan",
      plan: (annual: boolean): string => (annual ? "Plus, yearly" : "Plus, monthly"),
      trialUntil: (date: string) => `Free trial until ${date}`,
      renewsOn: (date: string) => `Renews on ${date}`,
      plusUntil: (date: string) => `Plus until ${date}`,
      cancel: "Cancel subscription",
      cancelTitle: "Cancel Plus?",
      cancelBody: (date: string) =>
        `You keep Plus until ${date}. After that, every pet, plan and reminder stays; only Plus's extras go back to the free plan.`,
      keep: "Keep Plus",
      canceledTitle: "Subscription canceled",
      canceledBody: (date: string) => `Renewal is off. You have Plus until ${date}.`,
      subscribeAgain: "Subscribe again",
      /** Where a real subscription is managed; the mock is managed here. */
      mockNote: "Test subscription: while billing is in development, it's managed here.",
      storeNote: "Your subscription is managed in your App Store or Google Play account.",
      /** Opens the store's own subscription page, where renewal is turned off. */
      openStore: (ios: boolean): string => (ios ? "Manage in the App Store" : "Manage in Google Play"),
    },

    card: {
      title: "Your plan",
      free: "Free plan",
      freeSummary: (pets: number, messages: number) =>
        `${englishCount(pets, "1 pet", "# pets")} and ${messages} assistant messages a day`,
      plusSummary: (pets: number, messages: number) =>
        `Up to ${pets} pets and ${messages} assistant messages a day`,
      seePlus: "See what Plus adds",
      manage: "Manage subscription",
      restore: "Restore purchases",
      devReset: "Reset to Free (development)",
    },

    settingsRow: "PETTO Plus",
    free: "Free",
    active: "Active",

    /** Under the assistant's field, when Free's messages for today are used. */
    assistantLimitNote: (plus: number) => `That's today's free messages. Plus gives you ${plus} a day.`,
    documentsWithPlus: (n: number) => `Up to ${n} documents with Plus`,
    documentsFreeNote: (n: number) => `The free plan keeps ${n} per pet`,
    limits: {
      documentsPerPet: (n: number) => `The free plan keeps ${n} documents per pet. Plus keeps more.`,
    },

    /** Deleting the account: a store subscription isn't cancelled with it. */
    deleteNote:
      "Deleting your account doesn't cancel a subscription bought in the App Store or Google Play. Cancel it there first: Account → Manage subscription shows where.",
    deleteNoteShort: "Doesn't cancel a store subscription: cancel it first in Account.",
  },

  /** Emails PETTO sends (Resend), in the owner's app language. Server-side only. */
  /**
   * The home screen and lock screen widgets. The app words everything here and
   * hands it to the native widgets; the picker's names and `setUp` are also
   * copied into the Android widget's strings.xml (a test keeps them the same).
   */
  widget: {
    dailyName: "Daily care",
    dailyDescription: "Your pet's care for today. Tick tasks off as you go.",
    nextName: "Next care",
    nextDescription: "What your pet needs next, at a glance.",
    /** Before the app has opened once, or after an update it hasn't seen yet. */
    setUp: "Open PETTO to set up this widget.",
    todaysCare: "Today's care",
    next: "Next",
    waitingToSync: "Waiting to sync",
    nothingToday: "Nothing planned for today",
    markDone: (title: string) => `Mark ${title} as done`,
    done: (title: string) => `${title}, done`,
    doneWaiting: (title: string) => `${title}, done, waiting to sync`,
    skipped: (title: string) => `${title}, skipped`,
    switchPet: "Switch pet",
    openAssistant: "Ask the assistant",
    openHome: "Open PETTO",
    signedOut: "Sign in to PETTO to see your pet's day.",
    /** The signed-out widget, over the sign-in screen's photo. */
    signInTitle: "Your pet's day, at a glance",
    signInBody: "Sign in to see today's care and tick it off right here.",
    signInAction: "Sign in",
    noPet: "Add a pet in PETTO to see their day here.",
    notLoaded: (pet: string) => `Open PETTO to load ${pet}'s day.`,
    /** Read aloud over the widget's skeleton while another account's data loads. */
    loading: "Loading your pet's day…",
    loadingPet: (pet: string) => `Loading ${pet}'s day…`,
    stale: (pet: string) => `Open PETTO to bring ${pet}'s day up to date.`,
  },

  emails: {
    hello: (name: string | null) => (name ? `Hi ${name},` : "Hi,"),
    tagline: "Know what your pet needs today",
    signOff: "The PETTO team",
    footer: "You're receiving this because you have a PETTO account. Questions? Just reply to this email.",
    plan: (annual: boolean): string => (annual ? "PETTO Plus, annual" : "PETTO Plus, monthly"),
    whatPlusAdds: "What Plus adds",
    benefits: {
      pets: (n: number) => `Up to ${n} pets`,
      assistant: (n: number) => `${n} assistant messages a day`,
      documents: (perPet: number, reads: number) => `${perPet} vet documents per pet, ${reads} read a day`,
      pdf: "Your pet's health record as a PDF to share",
    },
    receipt: {
      title: "Your receipt",
      number: "Receipt number",
      date: "Date",
      plan: "Plan",
      period: "Billing period",
      amount: "Amount",
      payment: "Payment",
      range: (from: string, to: string) => `${from} – ${to}`,
      trialAmount: (price: string, date: string) => `$0.00 today, then ${price} on ${date}`,
      mockPayment: "Test purchase: no payment was taken",
      storePayment: "Charged through your App Store or Google Play account",
      mockNote: "PETTO is still testing payments, so nothing was charged. This receipt shows what a real purchase would look like.",
    },
    manageHint: "You can manage or cancel your subscription anytime in the app: Account → Manage subscription.",
    welcome: {
      subject: "Welcome to PETTO Plus",
      title: "Welcome to PETTO Plus",
      body: "Thank you for choosing Plus. Everything it adds is ready in the app now, for every pet you care for.",
    },
    trialStarted: {
      subject: "Your PETTO Plus free trial has started",
      title: "Your free trial has started",
      body: (until: string, price: string) =>
        `Enjoy everything Plus adds, free until ${until}. If you keep it, it's ${price} for the year from then. Cancel anytime before that and you won't be charged.`,
    },
    resubscribed: {
      subject: "Welcome back to PETTO Plus",
      title: "Welcome back to Plus",
      body: "Plus is on again. Your pets, care plans and reminders were all here waiting for you.",
    },
    renewed: {
      subject: "Your PETTO Plus renewal receipt",
      title: "Plus renewed",
      body: (annual: boolean) =>
        `Your Plus subscription renewed for another ${annual ? "year" : "month"}. Thank you for staying with PETTO.`,
    },
    canceled: {
      subject: "Your PETTO Plus subscription is cancelled",
      title: "Your subscription is cancelled",
      body: (until: string) =>
        `Renewal is off, and you won't be charged again. You keep Plus until ${until}. After that, every pet, care plan and reminder stays; only Plus's extras go back to the free plan.`,
      comeBack: "Changed your mind? You can subscribe again anytime from Account in the app.",
    },
    ended: {
      subject: "Your PETTO Plus has ended",
      title: "Plus has ended",
      body: "Your account is on the free plan now. Every pet, care plan and reminder is still here, and reminders keep ringing as before.",
      comeBack: "Whenever you'd like Plus again, it's one tap away in the app.",
    },
  },
};

export type Messages = typeof en;
