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
    comingSoon: "Coming soon",
    withComingSoon: (label: string) => `${label}, coming soon`,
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
    petLimitBody: (limit: number) => `You've reached the limit of ${limit} pets on the free plan.`,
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
    nothingOn: (day: string) => `No completed or skipped activities on ${day}.`,
    nothingBetween: (from: string, to: string) =>
      `No completed or skipped activities from ${from} to ${to}.`,
    showAll: "Show all history",
    noHistory: "No history yet",
    noHistoryBody: "Completed and skipped care activities\nwill appear here.",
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
      `How much exercise does ${name} need?`,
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
    units: "Units",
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
    healthRecordsHint: "Records and care history",
    notifications: "Notifications",
    settings: "Settings",
    settingsHint: "Appearance, units, language",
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
    keepChats: "Assistant chats",
    keepChatsBody:
      "Your messages and photos for the assistant, and its replies, until you clear them.",
    keepDevice: "Your phone",
    keepDeviceBody:
      "A notification token, the phone's model, your time zone and language, so reminders arrive on time.",
    keepDiagnostics: "Diagnostics",
    keepDiagnosticsBody:
      "Error reports, to fix problems. Some sessions are recorded with all text and pictures hidden.",
    aiSection: "PETTO AI",
    aiTitle: "How the AI uses what you share",
    aiBody:
      "Your pet descriptions, the photos you ask it to look at and your assistant messages go to Anthropic (Claude), with your pet's profile and schedule. Anthropic may not train its models on them.",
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
    controlChats: "Assistant conversations",
    controlChatsHint: "Clear a conversation from the chat's menu",
    controlNotifications: "Notification history",
    controlNotificationsHint: "Clear the notifications you've received",
    controlPermissions: "Phone permissions",
    controlPermissionsHint: "Notifications, camera, photos and microphone",
    controlDelete: "Delete account",
    controlDeleteHint: "Deletes your account, your pets' information and your chats",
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
      "e.g. Max, 4 year old golden retriever, eats twice a day. Or just add a photo below and we'll describe your pet.",
    describePlaceholderShort: "e.g. Max, 4 year old golden retriever. Or just add a photo below.",
    describeLabel: "Describe your pet",
    changePhoto: "Change photo",
    removePhoto: "Remove photo",
    addPhoto: "Add a photo",
    recognizeHint: "Add a photo and we'll describe your pet",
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
      health: "Health & Care",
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
    healthCare: "Health & Care",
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
  },

  reminders: {
    promptTitle: (name: string) => `Get reminders for ${name}?`,
    promptBody: (name: string) =>
      `We'll let you know when it's time to feed ${name}, head out for a walk, or give medication, even when PETTO is closed.`,
    notNow: "Not now",
    turnOn: "Turn on",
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

  /** Care activities PETTO suggests for a new pet. */
  suggestions: {
    breakfast: "Breakfast",
    dinner: "Dinner",
    morningWalk: "Morning walk",
    eveningWalk: "Evening walk",
    middayWalk: "Midday walk",
    playSession: "Play session",
    litterCheck: "Litter check",
    morningFeed: "Morning feed",
    eveningFeed: "Evening feed",
    freshWater: "Fresh water",
    cageCleaning: "Cage cleaning",
    feeding: "Feeding",
    waterCheck: "Water check",
    tankCleaning: "Tank cleaning",
    morningHay: "Morning hay & pellets",
    eveningVegetables: "Evening vegetables",
    freeRoam: "Free roam time",
    cageSpotClean: "Cage spot clean",
    medication: "Medication",
  },
};

export type Messages = typeof en;
