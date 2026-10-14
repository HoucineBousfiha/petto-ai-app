// Arabic (Modern Standard Arabic). Typed against en.ts: a missing or extra key
// fails the typecheck. Shared with the server: keep it free of React Native
// imports.
//
// Numbers are written with Western digits (0–9), as across the Maghreb and in
// most Arabic apps, so they match the digits in dates, times and weights.
// Counted nouns follow Arabic grammar: one and two have their own forms (the
// dual), 3–10 take the plural, 11–99 the singular in the accusative, and 100+
// the singular. The dual also changes after a preposition ("ساعتان", but
// "قبل ساعتين"), so durations take a grammatical case.

import type { CareType } from "@/server/care/types";
import { arabicCount } from "../plural";
import { isWalk, type Messages } from "./en";

const WEEKDAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
/** Without the article, as CLDR's short forms: for tight spaces, and "كل يوم إثنين". */
const WEEKDAYS_SHORT = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

/** "الإثنين والأربعاء والجمعة": Arabic joins a list with "و". */
function weekdayList(days: number[]): string {
  return days.map((d) => WEEKDAYS[d]).join(" و");
}
const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

const ONE_DAY = 24 * 60;

/** Nominative stands alone ("ساعتان"); oblique follows a preposition or a verb ("قبل ساعتين"). */
type GrammaticalCase = "nominative" | "oblique";

/** A countable noun in each form a number can ask of it. */
type Noun = {
  /** 1 on its own, with "one" for clarity: "ساعة واحدة". */
  one: string;
  /** 1 after a preposition, where "one" is left out: "قبل ساعة". */
  single: string;
  dual: { nominative: string; oblique: string };
  /** 3–10. */
  plural: string;
  /** 11–99, in the accusative: "15 يومًا". */
  many: string;
};

const MINUTE: Noun = {
  one: "دقيقة واحدة",
  single: "دقيقة",
  dual: { nominative: "دقيقتان", oblique: "دقيقتين" },
  plural: "دقائق",
  many: "دقيقة",
};
const HOUR: Noun = {
  one: "ساعة واحدة",
  single: "ساعة",
  dual: { nominative: "ساعتان", oblique: "ساعتين" },
  plural: "ساعات",
  many: "ساعة",
};
const DAY: Noun = {
  one: "يوم واحد",
  single: "يوم",
  dual: { nominative: "يومان", oblique: "يومين" },
  plural: "أيام",
  many: "يومًا",
};
const REMINDER: Noun = {
  one: "تذكير واحد",
  single: "تذكير",
  dual: { nominative: "تذكيران", oblique: "تذكيرين" },
  plural: "تذكيرات",
  many: "تذكيرًا",
};
const WEEK: Noun = {
  one: "أسبوع واحد",
  single: "أسبوع",
  dual: { nominative: "أسبوعان", oblique: "أسبوعين" },
  plural: "أسابيع",
  many: "أسبوعًا",
};
const MONTH: Noun = {
  one: "شهر واحد",
  single: "شهر",
  dual: { nominative: "شهران", oblique: "شهرين" },
  plural: "أشهر",
  many: "شهرًا",
};
/** A year of time passed: "منذ عامين". */
const YEAR_AGO: Noun = {
  one: "عام واحد",
  single: "عام",
  dual: { nominative: "عامان", oblique: "عامين" },
  plural: "أعوام",
  many: "عامًا",
};
/** A year of age: "عمره 5 سنوات". */
const YEAR_OF_AGE: Noun = {
  one: "سنة واحدة",
  single: "سنة",
  dual: { nominative: "سنتان", oblique: "سنتين" },
  plural: "سنوات",
  many: "سنة",
};

/**
 * An estimated age between two counts: "نحو 3 أشهر", "حتى شهرين",
 * "من سنة إلى سنتين", "من 1 إلى 4 سنوات". After "من/إلى/حتى" the noun is oblique.
 */
function ageRange(min: number, max: number, noun: Noun): string {
  if (min === max) return `نحو ${count(max, noun, "oblique")}`;
  if (min === 0) return `حتى ${count(max, noun, "oblique")} تقريبًا`;
  if (min === 1 && max === 2) return `من ${noun.single} إلى ${noun.dual.oblique} تقريبًا`;
  return `من ${min} إلى ${count(max, noun, "oblique")} تقريبًا`;
}

/** A care activity: "3 أنشطة", "12 نشاطًا". */
const ACTIVITY: Noun = {
  one: "نشاط واحد",
  single: "نشاط",
  dual: { nominative: "نشاطان", oblique: "نشاطين" },
  plural: "أنشطة",
  many: "نشاطًا",
};

/** `n` of a noun: "5 دقائق", "15 دقيقة", "ساعتان". */
function count(n: number, noun: Noun, grammaticalCase: GrammaticalCase): string {
  return arabicCount(n, {
    zero: `0 ${noun.single}`,
    one: grammaticalCase === "nominative" ? noun.one : noun.single,
    two: noun.dual[grammaticalCase],
    few: `# ${noun.plural}`,
    many: `# ${noun.many}`,
    other: `# ${noun.single}`,
  });
}

/** 15 → "15 دقيقة", 60 → "ساعة واحدة", 90 → "ساعة و30 دقيقة", 1440 → "يوم واحد". */
function duration(minutes: number, grammaticalCase: GrammaticalCase): string {
  if (minutes < 60) return count(minutes, MINUTE, grammaticalCase);
  if (minutes % ONE_DAY === 0) return count(minutes / ONE_DAY, DAY, grammaticalCase);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return count(hours, HOUR, grammaticalCase);
  // Within a compound, a single hour needs no "واحدة": "ساعة و30 دقيقة".
  return `${count(hours, HOUR, hours === 1 ? "oblique" : grammaticalCase)} و${count(rest, MINUTE, grammaticalCase)}`;
}

/** "قبل 15 دقيقة", "قبل ساعتين". */
function before(minutes: number): string {
  return `قبل ${duration(minutes, "oblique")}`;
}

/** 18:30 → "6:30 م": ص before noon, م after. */
function time(hours: number, minutes: number): string {
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours >= 12 ? "م" : "ص"}`;
}

/** "22 سبتمبر", or "22 سبتمبر 2025" with the year. */
function dayMonth(date: Date, withYear = false): string {
  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return withYear ? `${label} ${date.getFullYear()}` : label;
}

const CARE_TYPES: Record<CareType, string> = {
  feeding: "إطعام",
  medication: "دواء",
  exercise: "تمرين",
  grooming: "نظافة",
  appointment: "موعد",
  custom: "أخرى",
};

/**
 * Counts for Plus's limits. `afterPreposition` is for after "حتى" / "إلى" /
 * "لمدة", where the dual takes the genitive ("حيوانين أليفين", "رسالتين").
 */
function petsCount(n: number, afterPreposition = false): string {
  return arabicCount(n, {
    zero: "0 حيوانات أليفة",
    one: "حيوان أليف واحد",
    two: afterPreposition ? "حيوانين أليفين" : "حيوانان أليفان",
    few: "# حيوانات أليفة",
    many: "# حيوانًا أليفًا",
    other: "# حيوان أليف",
  });
}

function messagesCount(n: number, afterPreposition = false): string {
  return arabicCount(n, {
    zero: "0 رسائل",
    one: "رسالة واحدة",
    two: afterPreposition ? "رسالتين" : "رسالتان",
    few: "# رسائل",
    many: "# رسالة",
    other: "# رسالة",
  });
}

function documentsCount(n: number, afterPreposition = false): string {
  return arabicCount(n, {
    zero: "0 مستندات",
    one: "مستند واحد",
    two: afterPreposition ? "مستندين" : "مستندان",
    few: "# مستندات",
    many: "# مستندًا",
    other: "# مستند",
  });
}

function daysCount(n: number, afterPreposition = false): string {
  return arabicCount(n, {
    zero: "0 أيام",
    one: "يوم واحد",
    two: afterPreposition ? "يومين" : "يومان",
    few: "# أيام",
    many: "# يومًا",
    other: "# يوم",
  });
}

export const ar: Messages = {
  languageName: "العربية",

  common: {
    loading: "جارٍ التحميل…",
    cancel: "إلغاء",
    save: "حفظ",
    done: "تم",
    clear: "مسح",
    delete: "حذف",
    back: "رجوع",
    goBack: "العودة",
    moreOptions: "خيارات إضافية",
    next: "التالي",
    close: "إغلاق",
    continue: "متابعة",
    retry: "إعادة المحاولة",
    tryAgain: "حاول مرة أخرى",
    skipForNow: "التخطي الآن",
    error: "خطأ",
    somethingWentWrong: "حدث خطأ ما",
    pleaseTryAgain: "حدث خطأ ما. يُرجى المحاولة مرة أخرى.",
    checkConnection: "تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.",
    couldntSave: "تعذّر الحفظ",
    notSet: "غير محدد",
    selectDate: "اختر التاريخ",
    selectTime: "اختر الوقت",
    yourPet: "حيوانك الأليف",
    nameRequired: "الاسم مطلوب",
    giveYourPetAName: "يُرجى إدخال اسم لحيوانك الأليف.",
    kg: "كغ",
    weight: (kg: string) => `${kg} كغ`,
    labelValue: (label: string, value: string) => `${label}، ${value}`,
    hours24: "24 ساعة",
    petLimitTitle: "بلغت الحد الأقصى",
    petLimitBody: (limit: number) => `يتّسع PETTO حاليًا لما يصل إلى ${petsCount(limit, true)}.`,
  },

  dates: {
    weekdaysShort: WEEKDAYS_SHORT,
    weekdaysLong: WEEKDAYS,
    weekdaysNarrow: ["ح", "ن", "ث", "ر", "خ", "ج", "س"],
    monthsLong: MONTHS,
    today: "اليوم",
    tomorrow: "غدًا",
    yesterday: "أمس",
    /** يوم ووقت: «أمس، 09:00». */
    dayAndTime: (day: string, time: string) => `${day}، ${time}`,
    time,
    dayMonth,
    weekdayDay: (weekday: string, day: number) => `${weekday} ${day}`,
    weekdayDayMonth: (date: Date, withYear = false) =>
      `${WEEKDAYS[date.getDay()]}، ${dayMonth(date, withYear)}`,
    monthYear: (month: number, year: number) => `${MONTHS[month]} ${year}`,
    weekdayList,
    range: (from: string, to: string) => `${from} – ${to}`,
    daysAgo: (days: number) => {
      if (days === 1) return "أمس";
      if (days < 14) return `منذ ${count(days, DAY, "oblique")}`;
      if (days < 60) return `منذ ${count(Math.floor(days / 7), WEEK, "oblique")}`;
      if (days < 365) return `منذ ${count(Math.floor(days / 30), MONTH, "oblique")}`;
      return `منذ ${count(Math.floor(days / 365), YEAR_AGO, "oblique")}`;
    },
    leadTime: (minutes: number) => duration(minutes, "nominative"),
    leadTimeBefore: before,
    // Arabic, but with the Western digits the rest of the app uses.
    pickerLocale: "ar@numbers=latn",
  },

  tabs: {
    home: "الرئيسية",
    assistant: "المساعد",
    history: "السجل",
  },

  auth: {
    logo: "شعار Petto",
    tagline: "شريكك الذكي الجديد\nفي رعاية حيوانك الأليف",
    continueWithEmail: "المتابعة بالبريد الإلكتروني",
    continueWithGoogle: "المتابعة باستخدام Google",
    continueWithApple: "المتابعة باستخدام Apple",
    termsPrefix: "بالمتابعة، فإنك توافق على\n",
    terms: "شروط الخدمة",
    and: " و",
    privacy: "سياسة الخصوصية",
    termsSuffix: ".",
  },

  emailAuth: {
    brandLine: "رعاية. مشاركة. تواصل.",
    signInTitle: "مرحبًا بعودتك",
    signInSubtitle: "سجّل الدخول لمواصلة رحلة رعاية حيوانك الأليف.",
    signUpTitle: "أنشئ حسابك",
    signUpSubtitle: "انضم إلى PETTO وامنح حيواناتك الأليفة أفضل رعاية.",
    identifier: "البريد الإلكتروني أو اسم المستخدم",
    email: "عنوان البريد الإلكتروني",
    username: "اسم المستخدم",
    usernameHint: "يظهر في ملفك الشخصي، ويمكنك أيضًا تسجيل الدخول به.",
    password: "كلمة المرور",
    newPasswordPlaceholder: (n: number) =>
      arabicCount(n, {
        zero: "# حرف على الأقل",
        one: "حرف واحد على الأقل",
        two: "حرفان على الأقل",
        few: "# أحرف على الأقل",
        many: "# حرفًا على الأقل",
        other: "# حرف على الأقل",
      }),
    confirmPassword: "أعد كتابة كلمة المرور",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    signIn: "تسجيل الدخول",
    createAccount: "إنشاء الحساب",
    or: "أو",
    noAccount: "جديد على PETTO؟",
    createOne: "أنشئ حسابًا",
    haveAccount: "لديك حساب بالفعل؟",
    signInInstead: "سجّل الدخول",
    checkEmailTitle: "تحقق من بريدك الإلكتروني",
    codeSentToLabel: "أرسلنا رمزًا من 6 أرقام إلى",
    codeSentToYourEmail: "أرسلنا رمزًا من 6 أرقام إلى بريدك الإلكتروني.",
    newDeviceHint: "أنت تسجل الدخول من جهاز جديد، لذا نحتاج إلى التأكد من هويتك.",
    enterCode: "أدخل الرمز",
    code: "رمز التحقق",
    didntReceive: "لم يصلك الرمز؟",
    resendIn: (time: string) => `إعادة إرسال الرمز بعد ${time}`,
    resendCode: "إعادة إرسال الرمز",
    codeResent: "رمز جديد في الطريق إليك.",
    backToSignIn: "العودة إلى تسجيل الدخول",
  },

  authErrors: {
    identifierRequired: "أدخل بريدك الإلكتروني أو اسم المستخدم.",
    emailRequired: "أدخل عنوان بريدك الإلكتروني.",
    usernameRequired: "اختر اسم مستخدم.",
    passwordRequired: "أدخل كلمة المرور.",
    passwordTooShort: (n: number) =>
      arabicCount(n, {
        zero: "استخدم # حرف على الأقل.",
        one: "استخدم حرفًا واحدًا على الأقل.",
        two: "استخدم حرفين على الأقل.",
        few: "استخدم # أحرف على الأقل.",
        many: "استخدم # حرفًا على الأقل.",
        other: "استخدم # حرف على الأقل.",
      }),
    passwordsDontMatch: "كلمتا المرور غير متطابقتين.",
    codeRequired: "أدخل الرمز المكوّن من 6 أرقام.",
    accountNotFound: "لا يوجد حساب بهذا البريد الإلكتروني أو اسم المستخدم.",
    wrongPassword: "كلمة المرور غير صحيحة.",
    emailTaken: "هذا البريد الإلكتروني مستخدم بالفعل في حساب PETTO.",
    usernameTaken: "اسم المستخدم هذا مستخدم بالفعل. جرّب اسمًا آخر.",
    invalidEmail: "أدخل عنوان بريد إلكتروني صالحًا.",
    invalidValue: "تحقق مما أدخلته وحاول مرة أخرى.",
    invalidUsernameCharacters: "يمكن أن يحتوي اسم المستخدم على حروف لاتينية وأرقام و- و_ فقط.",
    invalidUsernameLength: "اسم المستخدم هذا قصير جدًا أو طويل جدًا.",
    pwnedPassword: "ظهرت كلمة المرور هذه في تسريب للبيانات. اختر كلمة مرور أخرى.",
    weakPassword: "كلمة المرور هذه سهلة التخمين. اختر كلمة مرور أقوى.",
    wrongCode: "الرمز غير صحيح. تحقق منه وحاول مرة أخرى.",
    codeExpired: "انتهت صلاحية هذا الرمز. اطلب رمزًا جديدًا.",
    tooManyAttempts: "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.",
    useSocial: "يسجّل هذا الحساب الدخول باستخدام Google أو Apple. استخدم ذلك الزر بدلًا من ذلك.",
  },

  forgotPassword: {
    link: "نسيت كلمة المرور؟",
    title: "نسيت كلمة المرور؟",
    subtitle: "أدخل بريدك الإلكتروني أو اسم المستخدم وسنرسل إليك رمزًا لإعادة تعيينها.",
    sendCode: "إرسال الرمز",
    codeNote: "أدخله لاختيار كلمة مرور جديدة.",
    newTitle: "أنشئ كلمة مرور جديدة",
    newSubtitle: "اختر كلمة مرور جديدة لحسابك، وسيتم تسجيل دخولك مباشرةً بعد ذلك.",
    save: "الحفظ وتسجيل الدخول",
  },

  changePassword: {
    row: "كلمة المرور",
    change: "تغيير",
    title: "تغيير كلمة المرور",
    subtitle: "حافظ على أمان حسابك",
    currentTitle: "كلمة المرور الحالية",
    current: "كلمة المرور الحالية",
    currentPlaceholder: "كلمة المرور الحالية",
    newTitle: "كلمة المرور الجديدة",
    new: "كلمة المرور الجديدة",
    confirm: "أعد كتابة كلمة المرور الجديدة",
    confirmPlaceholder: "اكتب كلمة المرور الجديدة مرة أخرى",
    sameAsCurrent: "اختر كلمة مرور مختلفة عن كلمة المرور الحالية.",
    otherDevicesHint: "ستبقى مسجّلًا الدخول على هذا الجهاز، وسيُسجَّل خروجك من الأجهزة الأخرى.",
    confirmNote: "لحماية حسابك، نحتاج إلى التأكد من هويتك قبل تغيير كلمة المرور.",
    save: "تغيير كلمة المرور",
    changedTitle: "تم تغيير كلمة المرور",
    changedBody: "استخدم كلمة المرور الجديدة عند تسجيل الدخول في المرة القادمة.",
  },

  onboarding: {
    steps: {
      welcome: {
        title: "رفيقك اليومي في رعاية حيوانك الأليف",
        subtitle: "الرعاية والتذكيرات والسجل ومساعد ذكي مفيد، كلها في مكان واحد بسيط.",
        button: "اكتشف كيف يساعدك PETTO",
      },
      dailyCare: {
        title: "اعرف ما يحتاجه حيوانك الأليف اليوم",
        subtitle: "اطّلع على مهام رعاية اليوم بلمحة سريعة، ولا تفوّت اللحظات المهمة.",
        button: "التالي",
      },
      reminders: {
        title: "لا تفوّت اللحظات المهمة أبدًا",
        subtitle: "اضبط تذكيرات لمرة واحدة أو متكررة تناسب روتينك.",
        button: "التالي",
      },
      aiHistory: {
        title: "افهم حيوانك الأليف أكثر مع PETTO AI",
        subtitle: "اسأل عن روتينه ورعاية اليوم ونشاطه الأخير، فـPETTO يعرف ملفه مسبقًا.",
        button: "التالي",
      },
      ready: {
        title: "رعاية. مشاركة. تواصل.",
        subtitle: "كل شيء جاهز لتجعل PETTO جزءًا من الروتين اليومي لحيوانك الأليف.",
        button: "لنبدأ",
      },
    },
    skip: "تخطي",
    skipLabel: "تخطي التعريف بالتطبيق",
  },

  home: {
    settingUpAccount: "جارٍ إعداد حسابك",
    settingUpBody: "لا يستغرق ذلك عادةً سوى لحظات.",
    openMenu: "فتح القائمة",
    switchPet: (current: string) => `تبديل الحيوان الأليف، الحالي: ${current}`,
    notifications: "الإشعارات",
    notificationsUnread: "الإشعارات، توجد إشعارات غير مقروءة",
    from: "من",
    to: "إلى",
    clearRange: "مسح النطاق",
    backToToday: "العودة إلى اليوم",
    openCalendar: "فتح التقويم",
    calendar: "التقويم",
    filterBy: (label: string) => `تصفية: ${label}`,
    clearFilters: "مسح كل عوامل التصفية",
    clear: "مسح",
    nothingPlanned: "لا توجد أنشطة مخطط لها بعد",
    addFirstActivity: (pet: string) => `أضف أول نشاط رعاية من أجل ${pet}.`,
    quickAdd: {
      feeding: "إطعام",
      walk: "نزهة",
      medication: "دواء",
      vetVisit: "زيارة بيطرية",
    },
    addPreset: (label: string) => `إضافة ${label}`,
    overdue: "متأخرة",
    doneCount: (done: number, total: number) => `تم ${done} من ${total}`,
    allDoneToday: "اكتملت كل مهام اليوم!",
    noActivitiesThisDay: "لا توجد أنشطة في هذا اليوم",
    periods: {
      morning: "الصباح",
      afternoon: "بعد الظهر",
      evening: "المساء",
    },
    addCareActivity: "إضافة نشاط رعاية",
    yourPets: "حيواناتك الأليفة",
    chooseWho: "اختر الحيوان الذي تعتني به",
    selectPet: (name: string) => `اختيار ${name}`,
    addNewPet: "إضافة حيوان أليف جديد",
    noReminder: "بدون تذكير",
    headsUpBefore: (lead: string) => `تنبيه مبكر ${lead}`,
    complete: "إكمال",
    completeHint: "تعيينه كمكتمل",
    skip: "تخطي",
    skipHint: "تخطيه هذه المرة",
    edit: "تعديل",
    editHint: "تغيير الوقت أو التذكير، أو حذفه",
    snooze: "تأجيل",
    snoozeHint: "ذكّرني بعد قليل",
    /** "تأجيل 15 دقيقة"، "تأجيل ساعة"، "تأجيل 3 ساعات": the noun takes the oblique case. */
    snoozeFor: (minutes: number) => `تأجيل ${duration(minutes, "oblique")}`,
    snoozedUntil: (time: string) => `مؤجَّل حتى ${time}`,
    swipeDone: "تم",
    swipeSkip: "تخطي",
    swipeEdit: "تعديل",
    pastDay: (ago: string) => `يوم سابق · ${ago}`,
    pastDayLabel: (date: string, ago: string) => `عرض يوم سابق، ${date}، ${ago}`,
    pastDayHint: "يفتح التقويم لاختيار يوم آخر",
    minutesLate: (minutes: number) => `تأخر ${count(minutes, MINUTE, "oblique")}`,
    hoursLate: (hours: number) => `تأخر ${count(hours, HOUR, "oblique")}`,
    failedComplete: "تعذّر إكمال النشاط. يُرجى المحاولة مرة أخرى.",
    failedSkip: "تعذّر تخطي النشاط. يُرجى المحاولة مرة أخرى.",
    failedDelete: "تعذّر حذف النشاط. يُرجى المحاولة مرة أخرى.",
  },

  history: {
    title: "السجل",
    openCalendar: "فتح التقويم",
    calendar: "التقويم",
    showingRange: (range: string) => `يتم عرض ${range}. عرض السجل كاملًا`,
    nothingLogged: "لا يوجد ما يُعرض",
    nothingOn: (day: string) => `لا توجد أنشطة مكتملة أو متخطاة أو فات موعدها في ${day}.`,
    nothingBetween: (from: string, to: string) =>
      `لا توجد أنشطة مكتملة أو متخطاة أو فات موعدها من ${from} إلى ${to}.`,
    showAll: "عرض السجل كاملًا",
    noHistory: "لا يوجد سجل بعد",
    noHistoryBody: "ستظهر هنا أنشطة الرعاية المكتملة والمتخطاة والتي فات موعدها.",
    missedOn: (day: string, time: string) => `فات موعده · ${day}، ${time}`,
    missedHint: "يعرض خيارات تعيينه كمكتمل أو مُتخطًّى",
    markDone: "تمّ إنجازه",
    markDoneHint: "أنجزته لكن لم تسجّله في وقته",
    markSkipped: "تمّ تخطيه",
    markSkippedHint: "لم يتمّ، عن قصد",
    updateFailed: "تعذّر تعديل هذا النشاط. يُرجى المحاولة مرة أخرى.",
    loadingMore: "جارٍ تحميل الأنشطة السابقة",
    loadMoreFailed: "تعذّر تحميل الأنشطة السابقة.",
  },

  assistant: {
    title: (name: string) => `اسأل عن ${name}`,
    messagePlaceholder: "اكتب رسالة…",
    send: "إرسال",
    disclaimer: "PETTO ليس طبيبًا بيطريًا.",
    addReminder: "إضافة تذكير",
    atTimes: (when: string, times: string[]) =>
      `${when} الساعة ${times.length > 1 ? `${times.slice(0, -1).join("، ")} و${times[times.length - 1]}` : times[0]}`,
    addToCare: (name: string) => `إضافة إلى رعاية ${name}`,
    added: (name: string) => `أُضيف إلى رعاية ${name}`,
    addAll: (n: number) => `إضافة الكل (${n})`,
    healthReport: {
      title: "السجل الصحي بصيغة PDF",
      detail: (name: string) => `تطعيمات ${name} وزياراته البيطرية وأدويته وحساسيته، جاهزة للحفظ أو المشاركة.`,
      download: "تنزيل ملف PDF",
    },
    health: {
      alsoInRecord: (name: string) => `يُحفَظ أيضًا في السجل الصحي لـ${name}`,
      title: "للسجل الصحي",
      addToRecord: (name: string) => `أضف إلى السجل الصحي لـ${name}`,
      added: (name: string) => `أُضيف إلى السجل الصحي لـ${name}`,
      remindsOn: (date: string) => `سيذكّرك PETTO في ${date}`,
      addFailed: "تعذّرت الإضافة إلى السجل الصحي. يُرجى المحاولة مرة أخرى.",
    },
    addFailed: "تعذّرت إضافة هذا النشاط. يُرجى المحاولة مرة أخرى.",
    dismiss: "تجاهل",
    typing: "PETTO يكتب",
    jumpToReply: "PETTO يكتب ردّه. انتقل إلى آخر رسالة",
    replyFailed: "عذرًا، لم أتمكّن من الرد الآن.",
    sendFailed: "تعذّر إرسال رسالتك. تحقّق من اتصالك وحاول مرة أخرى.",
    loadFailed: "تعذّر تحميل المحادثة.",
    welcome: (name: string) =>
      `مرحبًا! أنا مساعد PETTO. اسألني عن أي شيء يخص ${name}: الصحة والغذاء والسلوك، أو اطلب مني ضبط تذكير.`,
    starters: (name: string) => [
      `ذكّرني بحبة دواء ${name} الساعة 9 مساءً`,
      `ما الطعام المناسب لـ${name} كل يوم؟`,
      `متى موعد التطعيم القادم لـ${name}؟`,
    ],
    limitReachedTitle: "انتهت رسائل اليوم",
    limitReachedBody: "لقد استخدمت كل رسائلك إلى المساعد لهذا اليوم. يمكنك متابعة الأسئلة غدًا.",
    limitNote: "لم تتبقَّ لك رسائل اليوم. نلقاك غدًا!",
    attachPhoto: "إضافة صورة",
    removePhoto: "إزالة الصورة",
    photoHint: "أرِ المساعد ما تسأل عنه",
    sentPhoto: "صورة أرسلتها",
    speak: "تحدّث برسالتك",
    voiceTitle: "اسأل بصوتك",
    voiceSubtitle: (name: string) => `اسأل عن أي شيء يخص ${name}.`,
    voiceExample: (name: string) => `«كم مرة يجب أن يأكل ${name} في اليوم؟»`,
    clearChat: "مسح المحادثة",
    scrollToTop: "العودة إلى الأعلى",
    clearChatTitle: "مسح هذه المحادثة؟",
    clearChatBody: (name: string) =>
      `ستُحذف رسائلك عن ${name}، أما الأنشطة التي أضفتها فتبقى في رعاية ${name}.`,
  },

  notifications: {
    title: "الإشعارات",
    unreadCount: (n: number) =>
      arabicCount(n, {
        zero: "لا توجد إشعارات غير مقروءة",
        one: "إشعار واحد غير مقروء",
        two: "إشعاران غير مقروءين",
        few: "# إشعارات غير مقروءة",
        many: "# إشعارًا غير مقروء",
        other: "# إشعار غير مقروء",
      }),
    allRead: "تمت قراءة الكل",
    caughtUp: "لا توجد إشعارات جديدة",
    caughtUpBody: "ستظهر هنا تذكيرات رعاية حيواناتك الأليفة.",
    clearAll: "مسح الكل",
    readAll: "قراءة الكل",
    read: "مقروء",
    unread: "غير مقروء",
    clear: "مسح",
    clearAllTitle: "مسح كل الإشعارات؟",
    clearAllBody: "سيؤدي ذلك إلى حذف سجل إشعاراتك بالكامل.",
    updateFailed: "تعذّر تحديث الإشعار. يُرجى المحاولة مرة أخرى.",
    clearFailed: "تعذّر مسح الإشعار. يُرجى المحاولة مرة أخرى.",
    readAllFailed: "تعذّر تعليم إشعاراتك كمقروءة. يُرجى المحاولة مرة أخرى.",
    clearAllFailed: "تعذّر مسح إشعاراتك. يُرجى المحاولة مرة أخرى.",
    rowLabel: (unread: boolean, headsUp: boolean, title: string, body: string) =>
      `${unread ? "غير مقروء. " : ""}${headsUp ? "تنبيه مبكر. " : ""}${title}. ${body}`,
  },

  profile: {
    title: "الحساب",
    petParent: "صديق الحيوانات",
    freePlan: "الخطة المجانية",
    today: "اليوم",
    billingSection: "الاشتراك والفوترة",
    subscription: "الاشتراك",
    free: "مجاني",
    billingHistory: "سجل الفواتير",
    noPayments: "لا توجد مدفوعات بعد",
    plusPlan: "PETTO Plus",
    accountSection: "الحساب",
    name: "الاسم",
    addName: "أضف اسمك",
    username: "اسم المستخدم",
    signedInWith: "تسجيل الدخول عبر",
    email: "البريد الإلكتروني",
    memberSince: "عضو منذ",
    signOut: "تسجيل الخروج",
    signOutConfirm: "هل تريد بالتأكيد تسجيل الخروج؟",
    deleteAccount: "حذف الحساب",
    deleteTitle: "حذف الحساب؟",
    deleteBody:
      "سيؤدي ذلك إلى حذف حسابك وجميع حيواناتك الأليفة وكل البيانات المرتبطة بها نهائيًا. لا يمكن التراجع عن هذا الإجراء.",
    deleteConfirm: "حذف حسابي",
    sureTitle: "تأكيد أخير",
    sureBody: "هذا الإجراء نهائي ولا يمكن التراجع عنه.",
    sureConfirm: "نعم، احذف كل شيء",
    assistantMessages: "رسائل المساعد",
    allowanceResets: "يتجدد رصيدك من الرسائل كل يوم",
    usedToday: "رسائل المساعد المستخدمة اليوم",
    messagesLeft: (n: number) =>
      arabicCount(n, {
        zero: "لم تتبقَّ لك رسائل اليوم",
        one: "تبقّت لك رسالة واحدة اليوم",
        two: "تبقّت لك رسالتان اليوم",
        few: "تبقّت لك # رسائل اليوم",
        many: "تبقّت لك # رسالة اليوم",
        other: "تبقّت لك # رسالة اليوم",
      }),
    openAssistant: "فتح المساعد",
    askAssistant: "اسأل المساعد",
  },

  settings: {
    title: "الإعدادات",
    appearance: "المظهر",
    system: "النظام",
    light: "فاتح",
    dark: "داكن",
    appearanceLabel: (label: string) => `المظهر: ${label}`,
    followsDevice: (dark: boolean) =>
      `يتبع إعداد جهازك، وهو الآن في الوضع ${dark ? "الداكن" : "الفاتح"}.`,
    staysFixed: (dark: boolean) =>
      `يبقى PETTO في الوضع ${dark ? "الداكن" : "الفاتح"} مهما كان إعداد جهازك.`,
    language: "اللغة",
    languageHint: "يخاطبك PETTO بلغتك في كل مكان: الشاشات والتذكيرات والاقتراحات.",
    restartTitle: "إعادة تشغيل PETTO؟",
    restartBody: "سيُعاد تشغيل PETTO للتبديل إلى العربية، لأنها تُقرأ من اليمين إلى اليسار.",
    restart: "إعادة التشغيل",
    preferences: "التفضيلات",
    notifications: "الإشعارات",
    pushLabel: "الإشعارات الفورية",
    pushOn: "مفعّلة",
    pushOff: "متوقفة",
    pushTurnOn: "تفعيل",
    pushHintOn:
      "تصلك التذكيرات حتى عندما يكون PETTO مغلقًا. لإيقافها، افتح إعدادات الإشعارات في هاتفك.",
    pushHintOff:
      "التذكيرات متوقفة، فلن يصلك تنبيه عندما يحين موعد الرعاية. أعد تفعيلها من إعدادات الإشعارات في هاتفك.",
    pushHintAsk: "فعّل التذكيرات ليصلك تنبيه عندما يحين وقت الإطعام أو النزهة أو الدواء.",
    pushOpensSettings: "يفتح إعدادات إشعارات PETTO في هاتفك",
    about: "حول التطبيق",
    version: "الإصدار",
  },

  menu: {
    title: "القائمة",
    close: "إغلاق القائمة",
    account: "الحساب",
    openProfile: "فتح ملفك الشخصي",
    yourProfile: "ملفك الشخصي",
    sections: {
      petCare: "رعاية الحيوانات",
      app: "التطبيق",
      getHelp: "الحصول على المساعدة",
    },
    myPets: "حيواناتي الأليفة",
    healthRecords: "السجلات الصحية",
    healthRecordsHint: "التطعيمات والزيارات والأوراق",
    notifications: "الإشعارات",
    settings: "الإعدادات",
    settingsHint: "المظهر واللغة والتذكيرات",
    reportIssue: "الإبلاغ عن مشكلة في التطبيق",
    helpCenter: "مركز المساعدة",
    privacyCenter: "مركز الخصوصية",
    contactUs: "تواصل معنا",
    rate: "قيّم Petto",
    rateUnavailableTitle: "غير متوفر في المتجر بعد",
    rateUnavailableMessage: "لم يُطرح Petto في المتجر بعد. ستتمكن من تقييمه من هنا فور توفره.",
    about: "حول التطبيق",
    aboutHint: "الشروط والخصوصية وإصدار التطبيق",
    plus: "PETTO Plus",
    plusHint: "المزيد لكل حيواناتك",
    newBadge: "جديد",
    withNew: (label: string) => `${label}، جديد`,
    unreadLabel: (label: string, count: string) => `${label}، ${count} غير مقروءة`,
    signOut: "تسجيل الخروج",
    signOutConfirm: "هل تريد بالتأكيد تسجيل الخروج؟",
    activePet: "الحيوان الحالي",
    activePetLabel: (details: string) => `الحيوان الحالي، ${details}`,
    showOtherPets: "يعرض حيواناتك الأليفة الأخرى للتبديل إليها",
    switch: "تبديل",
    switchTo: (name: string) => `التبديل إلى ${name}`,
  },

  reportIssue: {
    title: "الإبلاغ عن مشكلة",
    subtitle: "ساعدنا على تحسين Petto",
    kind: "ما نوع البلاغ؟",
    kinds: {
      bug: "خلل",
      display: "العرض",
      idea: "اقتراح",
      other: "أخرى",
    },
    whatHappened: "ماذا حدث؟",
    whatHappenedHint: "ما الذي كنت تفعله، وما الذي لم يعمل كما ينبغي",
    placeholder: "مثل: لم يصلني تذكير النزهة هذا الصباح…",
    screenshot: "لقطة شاشة",
    screenshotHint: "اختيارية، لكنها تساعدنا كثيرًا",
    addScreenshot: "إرفاق لقطة شاشة",
    addScreenshotHint: "اخترها من صورك",
    removeScreenshot: "إزالة لقطة الشاشة",
    screenshotFailed: "تعذّر إرفاق هذه الصورة",
    privacyTip:
      "نُرسل مع بلاغك إصدار التطبيق ونوع جهازك وآخر خطواتك في التطبيق، لنتمكّن من تحديد المشكلة.",
    send: "إرسال",
    messageRequired: "أخبرنا بما حدث",
    messageRequiredBody: "اكتب بضع كلمات عن المشكلة قبل الإرسال.",
    sentTitle: "شكرًا على إبلاغنا",
    sentBody: "أُرسل بلاغك، وسنعمل على معالجته.",
  },

  about: {
    title: "حول التطبيق",
    aboutPetto: "عن PETTO وفريقه",
    termsOfUse: "شروط الاستخدام",
    privacyPolicy: "سياسة الخصوصية",
    // Opens with an Arabic word, so the line reads right to left despite the Latin names.
    appFor: (app: string, platform: string) => `تطبيق ${app} لنظام ${platform}`,
    version: (version: string, build: string | null) => (build ? `${version} (${build})` : version),
    versionLabel: (version: string, build: string | null) =>
      build ? `الإصدار ${version}، رقم البناء ${build}` : `الإصدار ${version}`,
  },

  privacyCenter: {
    title: "مركز الخصوصية",
    introTitle: "خصوصيتك في PETTO",
    introBody:
      "ما يحتفظ به PETTO عنك وعن حيواناتك الأليفة، وكيف تتحكم فيه. نحن لا نبيع معلوماتك ولا نستخدمها في الإعلانات.",
    whatWeKeep: "ما نحتفظ به",
    keepAccount: "حسابك",
    keepAccountBody:
      "بريدك الإلكتروني واسم المستخدم، أو اسمك وبريدك الإلكتروني وصورتك من حساب Apple أو Google. وتبقى كلمة مرورك لدى مزوّد خدمة تسجيل الدخول، ولا تصل أبدًا إلى خوادم PETTO.",
    keepPets: "حيواناتك الأليفة",
    keepPetsBody:
      "ملفاتها الشخصية وصورها، والطريقة التي وصفتها بها: كتابةً أو بصوتك أو بصورة.",
    keepCare: "رعايتها",
    keepCareBody: "الأنشطة والتذكيرات، وما أنجزته منها أو تخطّيته أو فاتك.",
    keepHealth: "السجلات الصحية",
    keepHealthBody:
      "التطعيمات والزيارات البيطرية والأدوية والحساسية، والأوراق البيطرية التي تضيفها. وتُحفظ الأوراق ملفاتٍ خاصة تُحذف مع الحيوان أو مع حسابك.",
    keepChats: "محادثات المساعد",
    keepChatsBody: "رسائلك وصورك إلى المساعد وردوده، إلى أن تمسحها.",
    keepPlus: "PETTO Plus",
    keepPlusBody:
      "إذا اشتركت، نحتفظ بخطتك وتواريخها وكل تغيير يطرأ عليها. وتتولى Apple أو Google استلام الدفع، ولا يرى PETTO بطاقتك أبدًا.",
    keepDevice: "هاتفك",
    keepDeviceBody:
      "رمز خاص بالإشعارات، وطراز هاتفك، ومنطقتك الزمنية ولغتك، لتصلك التذكيرات في موعدها. ويحتفظ هاتفك أيضًا بنسخة من حيواناتك وأسبوعها، وبتذكيرات اليومين القادمين وما تعرضه أدوات PETTO على شاشتك، ليعمل PETTO دون اتصال. ويُحذف ذلك عند تسجيل الخروج.",
    keepDiagnostics: "بيانات التشخيص",
    keepDiagnosticsBody:
      "تقارير الأخطاء، لإصلاح المشكلات. وتُسجَّل بعض الجلسات مع إخفاء كل النصوص والصور.",
    aiSection: "الذكاء الاصطناعي في PETTO",
    aiTitle: "كيف يستخدم الذكاء الاصطناعي ما تشاركه",
    aiBody:
      "تُرسَل أوصاف حيواناتك والصور التي تطلب منه النظر فيها والأوراق البيطرية التي تضيفها ورسائلك إلى المساعد إلى Anthropic ‏(Claude)، مع ملف حيوانك وجدوله وسجله الصحي، وخطتك وما استخدمته منها اليوم. ولا يُحفظ شيء مما يُقرأ من أوراقك قبل أن تراجعه، وإذا غيّرت أوراقك تفصيلًا في ملخّص حيوانك، يعيد الذكاء الاصطناعي كتابته. ولا يحق لـAnthropic تدريب نماذجها عليها.",
    aiVoice: "صوتك",
    aiVoiceBody:
      "يحوّل هاتفك ما تقوله إلى نص. ولا يتلقّى PETTO إلا النص، ولا يتلقّى التسجيل أبدًا.",
    aiTip: "شارك ما يخص حيوانك الأليف فقط، فلا حاجة إلى ذكر أي معلومات شخصية.",
    controls: "أدوات التحكم",
    controlName: "اسمك",
    controlNameHint: "غيّره من صفحة حسابك",
    controlPets: "الحيوانات والصور",
    controlPetsHint: "عدّل حيوانًا أليفًا أو احذفه، أو غيّر صورته",
    controlHealth: "السجلات الصحية",
    controlHealthHint: "أضف الأوراق البيطرية أو احذفها، أو عدّل العناصر، أو صدّر ملف PDF",
    controlChats: "محادثات المساعد",
    controlChatsHint: "امسح أي محادثة من قائمة الدردشة",
    controlNotifications: "سجل الإشعارات",
    controlNotificationsHint: "امسح الإشعارات التي وصلتك",
    controlPermissions: "أذونات الهاتف",
    controlPermissionsHint: "الوصول إلى الإشعارات والكاميرا والصور والميكروفون",
    controlPlus: "PETTO Plus",
    controlPlusHint: "اطّلع على خطتك أو أدِرها أو ألغِها",
    controlDelete: "حذف الحساب",
    controlDeleteHint: "يحذف حسابك ومعلومات حيواناتك الأليفة وسجلاتها الصحية ومحادثاتك",
    requests: "راسلنا",
    requestsBody:
      "راسلنا للحصول على نسخة من معلوماتك، أو لتصحيحها أو حذفها (بما فيها الصور)، أو للاعتراض على طريقة استخدامنا لها. نردّ خلال 30 يومًا.",
    sendRequest: "أرسل طلب خصوصية",
    requestSubject: "PETTO: طلب خصوصية",
    noMailTitle: "لا يوجد تطبيق بريد",
    noMailBody: (email: string) => `راسلنا على ${email}.`,
    readMore: "اقرأ المزيد",
  },

  pets: {
    title: "حيواناتي الأليفة",
    count: (n: number) =>
      arabicCount(n, {
        zero: "لا توجد حيوانات أليفة",
        one: "حيوان أليف واحد",
        two: "حيوانان أليفان",
        few: "# حيوانات أليفة",
        many: "# حيوانًا أليفًا",
        other: "# حيوان أليف",
      }),
    loadFailed: "تعذّر تحميل حيواناتك الأليفة",
    noPets: "لا توجد حيوانات أليفة بعد",
    noPetsBody: "أضف أول حيوان أليف لديك، وسيُعدّ PETTO روتين رعاية يناسبه.",
    addPet: "إضافة حيوان أليف",
    addNewPet: "إضافة حيوان أليف جديد",
    addNewPetBody: "لكل حيوان أليف روتين رعاية وتذكيرات خاصة به.",
    cardView: "عرض البطاقات",
    listView: "عرض القائمة",
    deleteFailedTitle: "تعذّر الحذف",
    deleteFailedBody: (name: string) => `لم يُحذف ${name}. يُرجى المحاولة مرة أخرى.`,
    deleteTitle: (name: string) => `حذف ${name}؟`,
    deleteBody: (name: string) =>
      `سيُحذف ملف ${name} وأنشطة رعايته وتذكيراته. لا يمكن التراجع عن ذلك.`,
    active: "الحالي",
    activePet: "الحيوان الحالي",
    makeActive: "اجعله الحالي",
    showOnHome: (name: string) => `عرض ${name} في الرئيسية`,
    opensProfile: "يفتح ملفه الكامل",
    bringsToFront: "يعرضه في المقدمة",
    bringsItToFront: "يعرضها في المقدمة",
    age: "العمر",
    weight: "الوزن",
    sex: "الجنس",
    about: (name: string) => `عن ${name}`,
    deletePet: (name: string) => `حذف ${name}`,
    editProfile: "تعديل الملف",
    editPetProfile: (name: string) => `تعديل ملف ${name}`,
    profileTitle: "ملف الحيوان الأليف",
    summarizedBy: "ملخص من PETTO",
    details: "التفاصيل",
    detailsHint: "نظرة سريعة على أهم المعلومات",
    type: "النوع",
    breed: "السلالة",
    birthday: "تاريخ الميلاد",
    activityLevel: "مستوى النشاط",
    healthDiet: "الصحة والتغذية",
    healthDietHint: "ما يأكله وما يجب تجنبه",
    diet: "النظام الغذائي",
    allergies: "الحساسية",
    notes: "ملاحظات",
    notesHint: "العادات والتاريخ الصحي وأي شيء آخر",
    noNotes: "لا توجد ملاحظات بعد",
    added: (date: string) => `أُضيف في ${date}`,
  },

  editPet: {
    title: "تعديل الملف",
    basics: "الأساسيات",
    basicsHint: "الصورة والاسم والنوع",
    changePhoto: "تغيير الصورة",
    addPhoto: "إضافة صورة",
    removePhoto: "إزالة الصورة",
    name: "الاسم",
    namePlaceholder: "اسم حيوانك الأليف",
    petType: "نوع الحيوان",
    otherTypePlaceholder: "مثل: أرنب، هامستر، سلحفاة",
    breed: "السلالة",
    breedPlaceholder: "مثل: غولدن ريتريفر",
    details: "التفاصيل",
    detailsHint: "الجنس والعمر والوزن والنشاط",
    sex: "الجنس",
    birthday: "تاريخ الميلاد",
    birthdayLabel: (shown: string) => `تاريخ الميلاد: ${shown}`,
    birthdayHint: "يفتح أداة لاختيار الشهر والسنة",
    monthAndYear: "الشهر والسنة",
    clearBirthday: "مسح تاريخ الميلاد",
    weight: "الوزن",
    weightLabel: "الوزن بالكيلوغرام",
    activityLevel: "مستوى النشاط",
    healthDiet: "الصحة والتغذية",
    healthDietHint: "ما يأكله وما يجب تجنبه",
    diet: "النظام الغذائي",
    dietPlaceholder: "مثل: طعام جاف مرتين يوميًا",
    allergies: "الحساسية",
    allergiesPlaceholder: "مثل: الدجاج، حبوب اللقاح",
    notes: "ملاحظات",
    notesHint: "العادات والتاريخ الصحي وأي شيء آخر",
    notesPlaceholder: "مثل: يخاف من الرعد، ويحب مداعبة بطنه…",
    uploadFailedTitle: "فشل الرفع",
    uploadFailedBody: "تعذّر رفع الصورة. يُرجى المحاولة مرة أخرى.",
    nameRequiredBody: "يحتاج حيوانك الأليف إلى اسم.",
    checkWeightTitle: "تحقّق من الوزن",
    checkWeightBody: "أدخل الوزن بالكيلوغرام، مثل 12.5.",
  },

  addPet: {
    title: "إضافة حيوان أليف",
    info: "معلومات",
    tabs: {
      describe: "الوصف",
      form: "النموذج",
    },
    describePlaceholder:
      "مثال: ماكس، كلب غولدن ريتريفر عمره 4 سنوات، يأكل مرتين يوميًا. أو أضف صورة فقط وسنصف حيوانك الأليف.",
    describePlaceholderShort: "مثال: ماكس، كلب غولدن ريتريفر عمره 4 سنوات. أو أضف صورة في الأسفل.",
    describeLabel: "صِف حيوانك الأليف",
    changePhoto: "تغيير الصورة",
    removePhoto: "إزالة الصورة",
    addPhoto: "إضافة صورة",
    recognizeHint: "أضف صورة وسنصف حيوانك الأليف",
    photoCard: {
      title: "أضف صورة حيوانك الأليف",
      addedTitle: "صورة حيوانك الأليف",
      addHint: "ارفع صورة أو التقط واحدة",
      changeHint: "اضغط لتغييرها",
      analyzing: "يحلّلها الذكاء الاصطناعي الآن",
    },
    readingPhoto: "نتعرّف على حيوانك من الصورة…",
    readingSteps: [
      "نتعرّف على حيوانك من الصورة…",
      "نحدّد السلالة…",
      "نقدّر العمر…",
      "نكتب الوصف…",
    ],
    expandEditor: "الكتابة بملء الشاشة",
    voice: {
      title: "الوصف بالصوت",
      subtitle: "أخبرنا باسمه وعمره وطعامه وعاداته.",
      language: "اللغة",
      tapToStart: "اضغط على الميكروفون وابدأ الكلام",
      listening: "نستمع إليك…",
      paused: "اضغط على الميكروفون لمتابعة الكلام",
      polishing: "نرتّب كلماتك…",
      example: "«ماكس كلب بيغل عمره 3 سنوات. يأكل مرتين يوميًا ويحب النزهات الطويلة.»",
      micLabel: (listening: boolean) => (listening ? "إيقاف الاستماع" : "بدء الاستماع"),
      noSpeech: "لم نسمع شيئًا. اضغط على الميكروفون وحاول مرة أخرى.",
      notAboutPetTitle: "لم نسمع شيئًا عن حيوانك",
      notAboutPetBody: "حاول مرة أخرى وحدّثنا عن حيوانك الأليف: اسمه وعمره وما يأكله.",
      permissionTitle: "الميكروفون مطلوب",
      permissionBody: "اسمح لتطبيق PETTO باستخدام الميكروفون والتعرّف على الكلام من الإعدادات لتصف حيوانك بالصوت.",
      languageNotSupported: "لا يستطيع هذا الهاتف التعرّف على الكلام بهذه اللغة. جرّب لغة أخرى، أو اكتب بدلًا من ذلك.",
      needsUpdateTitle: "يلزم التحديث",
      needsUpdateBody: "يتطلب الإدخال الصوتي أحدث إصدار من PETTO. يُرجى تحديث التطبيق.",
      failed: "حدثت مشكلة في الإدخال الصوتي. يُرجى المحاولة مرة أخرى.",
      openSettings: "فتح الإعدادات",
    },
    planHint: "كلما أخبرتنا أكثر عن وجباته ونزهاته وصحته، استطعنا تصميم خطة رعاية تناسبه أكثر.",
    reviewSubtitle: "راجع ما وجدناه، ثم أكمل الباقي.",
    aiFilled: "أكملناه من وصفك",
    profileDetails: "تفاصيل الملف",
    nameNeeded: "مطلوب لإنشاء الملف",
    aboutSection: "نبذة عنه",
    aboutSubtitle: "النوع والسلالة والعمر والحجم",
    careSection: "الرعاية والصحة",
    careSubtitle: "الطعام والحساسية وأي شيء آخر",
    weightPlaceholder: "مثال: 12.5",
    editorHint: "خذ وقتك. كل تفصيل تضيفه يساعدنا على معرفة حيوانك الأليف أكثر.",
    photoFollowUp: "أضف اسمه وعمره وشيئًا عن عاداته.",
    photoDescribeYourself: "صِف حيوانك الأليف بكلماتك.",
    photoReadFailed: "تعذّرت قراءة الصورة. صِف حيوانك الأليف بكلماتك.",
    notAPetTitle: "لا يبدو هذا حيوانًا أليفًا",
    notAPetBody: "لم نجد أي حيوان في هذه الصورة. يُرجى اختيار صورة لحيوانك الأليف.",
    unclearPhotoTitle: "لا نرى حيوانك بوضوح",
    unclearPhotoBody:
      "الصورة مظلمة جدًا أو غير واضحة، فلا نستطيع وصف حيوانك. يمكنك الاحتفاظ بها ووصفه بنفسك، أو اختيار صورة أخرى.",
    keepPhoto: "الاحتفاظ بهذه الصورة",
    chooseAnotherPhoto: "اختيار صورة أخرى",
    tellUsMore: "أخبرنا بالمزيد",
    tellUsMoreBody: "يُرجى وصف حيوانك الأليف بتفاصيل أكثر قليلًا.",
    steps: {
      basic: "الأساسيات",
      health: "السجلات الصحية",
      routine: "الروتين",
      notes: "ملاحظات",
    },
    stepLabel: (n: number, label: string, current: boolean, completed: boolean) =>
      `الخطوة ${n}: ${label}${current ? "، الحالية" : ""}${completed ? "، مكتملة" : ""}`,
    basicInfo: "المعلومات الأساسية",
    petName: "اسم الحيوان الأليف",
    petNamePlaceholder: "ما اسم حيوانك الأليف؟",
    petType: "نوع الحيوان",
    sex: "الجنس",
    dateOfBirth: "تاريخ الميلاد",
    selectBirthdate: "اختر تاريخ الميلاد",
    birthdateLabel: (date: string) => `اختر تاريخ الميلاد: ${date}`,
    healthCare: "السجلات الصحية",
    breed: "السلالة",
    breedPlaceholder: "مثل: غولدن ريتريفر",
    weight: "الوزن",
    activityLevel: "مستوى النشاط",
    diet: "النظام الغذائي",
    dietPlaceholder: "مثل: طعام جاف مرتين يوميًا",
    allergies: "الحساسية",
    allergiesPlaceholder: "مثل: الدجاج، حبوب اللقاح",
    additionalNotes: "ملاحظات إضافية",
    notes: "ملاحظات",
    notesPlaceholder: "عادات خاصة، تاريخ طبي، ألعاب مفضلة...",
    routineOptional: "اختياري: املأ ما تعرفه وسنُعدّ لك روتين رعاية.",
    dailyRoutine: "الروتين اليومي",
    mealsPerDay: "عدد الوجبات يوميًا",
    mealsLabel: (n: number) =>
      arabicCount(n, {
        zero: "بدون وجبات",
        one: "وجبة واحدة",
        two: "وجبتان",
        few: "# وجبات",
        many: "# وجبة",
        other: "# وجبة",
      }),
    firstMealTime: "وقت الوجبة الأولى",
    firstMealTimeLabel: (time: string) => `وقت الوجبة الأولى: ${time}`,
    walksPerDay: "عدد النزهات يوميًا",
    playSessionsPerDay: "عدد جلسات اللعب يوميًا",
    medication: "الدواء",
    takesMedication: "يتناول دواءً",
    medicationName: "اسم الدواء",
    medicationPlaceholder: "مثل: حبوب الوقاية من الديدان",
    medicationTime: "وقت الدواء",
    medicationTimeLabel: (time: string) => `وقت الدواء: ${time}`,
    grooming: "النظافة",
    groomingFrequency: "تكرار العناية بالنظافة",
    vetVisit: "زيارة الطبيب البيطري",
    upcomingVetVisit: "الزيارة البيطرية القادمة",
    vetVisitLabel: (date: string) => `تاريخ الزيارة البيطرية: ${date}`,
    createProfile: "إنشاء الملف",
    choosePetType: "اختر نوع الحيوان",
    searchPetType: "ابحث عن نوع الحيوان...",
    clearSearch: "مسح البحث",
    useCustomType: (type: string) => `استخدام «${type}»`,
    understanding: "نتعرّف على\nحيوانك الأليف...",
    extracting: "يستخلص الذكاء الاصطناعي المعلومات\nالمهمة من وصفك.",
    aiIllustration: "روبوت ذكاء اصطناعي يحلّل معلومات الحيوان الأليف",
    aiFailed: "تعذّرت قراءة وصفك. يُرجى المحاولة مرة أخرى.",
    aiNotEnough: "لم نجد تفاصيل كافية في وصفك. يُرجى المحاولة مرة أخرى بمعلومات أكثر.",
    notSignedIn: "لم تعد مسجّل الدخول. يُرجى تسجيل الدخول مرة أخرى.",
    saveFailed: "حدث خطأ ما. يُرجى المحاولة مرة أخرى.",
    editDetails: "تعديل التفاصيل",
    doneEditing: "إنهاء التعديل",
    resetChanges: "التراجع عن التغييرات",
    saveEdits: "حفظ التعديلات",
    meet: (name: string) => `تعرّف على ${name}`,
    age: "العمر",
    activity: "النشاط",
    name: "الاسم",
    petNameShort: "اسم الحيوان",
    species: "النوع",
    weightKg: "الوزن (كغ)",
    addField: (label: string) => `أضف ${label}...`,
    addDiet: "أضف النظام الغذائي...",
    addNotes: "أضف ملاحظات...",
    detailsUpdated: "تم تحديث التفاصيل",
    createNamedProfile: (name: string) => `إنشاء ملف ${name}`,
    reviewHint: "راجع أي معلومة وعدّلها قبل أن ننشئ الملف.",
    goBackAndRetry: "العودة والمحاولة مرة أخرى",
    mealsPerDayShort: (n: number) =>
      arabicCount(n, {
        zero: "بدون وجبات",
        one: "وجبة واحدة يوميًا",
        two: "وجبتان يوميًا",
        few: "# وجبات يوميًا",
        many: "# وجبة يوميًا",
        other: "# وجبة يوميًا",
      }),
  },

  petDone: {
    allSet: "كل شيء جاهز",
    // Addressed to the pet: "بك" reads for a male or a female pet alike.
    welcome: (name: string) => `أهلًا بك في العائلة يا ${name}!`,
    routineTitle: (name: string) => `روتين رعاية ${name}`,
    activityCount: (n: number) => count(n, ACTIVITY, "nominative"),
    fromDescription: "بناءً على ما أخبرتنا به · يمكنك تعديله في أي وقت",
    fromPreferences: "بناءً على إجاباتك · يمكنك تعديله في أي وقت",
    routineWhen: (times: string[], repeat: string) => `${times.join("، ")} · ${repeat}`,
    upNext: "التالي",
    /** "ونشاط آخر", "ونشاطان آخران", "و3 أنشطة أخرى", "و12 نشاطًا آخر". */
    moreActivities: (n: number) =>
      arabicCount(n, {
        zero: "",
        one: "ونشاط آخر",
        two: "ونشاطان آخران",
        few: "و# أنشطة أخرى",
        many: "و# نشاطًا آخر",
        other: "و# نشاط آخر",
      }),
    settingUp: (name: string) => `جارٍ إعداد روتين ${name}…`,
    noRoutineTitle: "لا توجد أنشطة بعد",
    noRoutineBody: (name: string) =>
      `أضف أنشطة رعاية ${name} من الصفحة الرئيسية متى شئت، كالوجبات والنزهات والأدوية.`,
    goHome: (name: string) => `الانتقال إلى صفحة ${name}`,
  },

  routineSetup: {
    preparing: (name: string) => `جارٍ تجهيز الاقتراحات من أجل ${name}...`,
    title: (name: string) => `لنُعِدّ روتين ${name}`,
    subtitle: (name: string) =>
      `نقترح أنشطة الرعاية هذه بناءً على ملف ${name}. اختر ما يناسبك.`,
    itemLabel: (title: string, time: string) => `${title} الساعة ${time}`,
    addSelected: (n: number) => `إضافة المحدد (${n})`,
    repeat: {
      daily: "يوميًا",
      once: "مرة واحدة",
      weekly: "أسبوعيًا",
      repeating: "متكرر",
    },
  },

  care: {
    types: CARE_TYPES,
    activity: "نشاط",
    status: {
      overdue: "متأخر",
      snoozed: "مؤجَّل",
      moved: "تم نقله",
      done: "تم",
      skipped: "تم تخطيه",
      missed: "فات موعده",
    },
    missedLabel: "فات موعده: لم يُعيَّن كمكتمل أو مُتخطًّى في وقته",
    noReminder: "بدون تذكير",
    completed: "مكتمل",
    markComplete: "تعيين كمكتمل",
    newActivity: "نشاط جديد",
    activityType: "نوع النشاط",
    activityTypeHint: "اختر ما يحتاجه حيوانك الأليف",
    title: "العنوان",
    titleHint: "أضف وصفًا قصيرًا (اختياري)",
    titlePlaceholder: "مثل: الفطور، نزهة المساء…",
    time: "الوقت",
    timeHint: "متى يجب أن يتم؟",
    repeat: "التكرار",
    repeatHint: "كم مرة يتكرر؟",
    repeatOptions: {
      daily: "يوميًا",
      weekdays: "أيام محددة",
      once: "مرة واحدة",
    },
    reminder: "التذكير",
    reminderHint: "احصل على إشعار عندما يحين الوقت",
    headsUp: "تنبيه مبكر",
    optional: "اختياري",
    headsUpExplain: "إشعار إضافي قبل حلول الموعد",
    noRemindersTitle: "لا تذكيرات لهذا النشاط",
    noRemindersBody: "لن تتلقى إشعارًا عند حلول موعده.",
    selectDays: "اختر الأيام",
    selectDaysBody: "اختر يومًا واحدًا على الأقل من أيام الأسبوع.",
    createFailed: "تعذّر إنشاء النشاط. حاول مرة أخرى.",
    editActivity: "تعديل النشاط",
    thisOneOnly: "تُطبَّق التغييرات على هذا الموعد فقط",
    oneTime: "مرة واحدة",
    everyDay: "كل يوم",
    // "كل يوم إثنين" for one day, "أيام الإثنين والأربعاء" for several.
    everyWeekdays: (days: number[]) =>
      days.length === 1 ? `كل يوم ${WEEKDAYS_SHORT[days[0]]}` : `أيام ${weekdayList(days)}`,
    everyNDays: (n: number) =>
      arabicCount(n, {
        zero: "كل يوم",
        one: "كل يوم",
        two: "كل يومين",
        few: "كل # أيام",
        many: "كل # يومًا",
        other: "كل # يوم",
      }),
    deleteActivity: "حذف هذا النشاط",
    removesOnlyThis: "يحذف هذا الموعد فقط",
    removesFromSchedule: "يزيله من جدولك",
    when: "الموعد",
    moveJustThis: "انقل هذا الموعد فقط",
    pickNewTime: "اختر يومًا أو وقتًا جديدًا",
    day: "اليوم",
    backTo: (slot: string) => `العودة إلى ${slot}`,
    moveBackTo: (slot: string) => `إعادته إلى ${slot}`,
    justThisOne: "لهذا الموعد فقط",
    whenToNotify: "متى نذكّرك",
    noReminderThisOne: "لا تذكير لهذا الموعد",
    noReminderThisOneBody: "لن تتلقى إشعارًا بشأنه.",
    newTag: "جديد",
    cantEdit: "لا يمكن تعديل هذا النشاط",
    cantEditBody: "تم إكماله أو تخطيه أو حذفه في هذه الأثناء.",
    saveFailed: "تعذّر حفظ تغييراتك. حاول مرة أخرى.",
    deleteTitle: "حذف هذا النشاط؟",
    deleteRepeating: (title: string, when: string) =>
      `سيُحذف «${title}» ${when}. تبقى مواعيد «${title}» الأخرى كما هي.`,
    deleteOnce: (title: string, when: string) => `سيُحذف «${title}» ${when} من جدولك.`,
    slot: (day: "today" | "tomorrow" | null, date: string, time: string) =>
      `${day === "today" ? "اليوم" : day === "tomorrow" ? "غدًا" : date} الساعة ${time}`,
    earlier: (minutes: number) => `تقديم ${count(minutes, MINUTE, "oblique")}`,
    later: (minutes: number) => `تأخير ${count(minutes, MINUTE, "oblique")}`,
    timeLabel: (time: string) => `الوقت، ${time}`,
    timeHintPicker: "يفتح أداة لاختيار الوقت بدقة",
    dayBefore: "اليوم السابق",
    dayAfter: "اليوم التالي",
    dayLabel: (day: string) => `اليوم، ${day}`,
    dayHintPicker: "يفتح أداة لاختيار اليوم",
    remindMe: "ذكّرني",
    noHeadsUp: "بدون تنبيه مبكر",
    none: "بدون",
    suggested: "مقترح",
    leadSuggested: (lead: string) => `${lead}، مقترح`,
    leadAt: (lead: string, time: string) => `${lead}، الساعة ${time}`,
    remindMeAt: (time: string) => `ذكّرني الساعة ${time}`,
    // Each phrase carries its own "لـ", so the sentences below read "يمنحك وقتًا كافيًا لتجهيز الطعام".
    prep: (type: CareType, minutes: number): string => {
      switch (type) {
        case "feeding":
          return "لتجهيز الطعام";
        case "medication":
          return "لتحضير الجرعة وقطعة حلوى تخفيها فيها";
        case "exercise":
          return "لإنهاء ما تفعله والاستعداد للخروج";
        case "grooming":
          return "لتجهيز الفرشاة والمناشف والشامبو";
        case "appointment":
          return minutes >= ONE_DAY
            ? "للاستعداد، فبعض الزيارات تتطلب صيامًا أو إحضار عيّنة"
            : "لتجهيز حقيبة النقل والسجلات ثم الانطلاق";
        default:
          return "للاستعداد";
      }
    },
    remindedWhenDue: "سنذكّرك عندما يحين الموعد",
    remindedAt: (time: string) => `سنذكّرك الساعة ${time}`,
    headsUpTip: (lead: number, prep: string) =>
      `نصيحة: تنبيه مبكر ${before(lead)} يمنحك وقتًا كافيًا ${prep}.`,
    headsUpThenReminder: (lead: number) => `تنبيه مبكر ${before(lead)}، ثم تذكيرك في الموعد`,
    headsUpAtThenReminder: (when: string, time: string) =>
      `تنبيه مبكر ${when}، ثم تذكيرك الساعة ${time}`,
    givesTimeTo: (prep: string) => `يمنحك وقتًا كافيًا ${prep}.`,
    headsUpAt: (time: string) => `الساعة ${time}`,
    headsUpNightBefore: (time: string) => `الساعة ${time} في الليلة السابقة`,
    headsUpDayBefore: (time: string) => `في اليوم السابق الساعة ${time}`,
  },

  datePicker: {
    selectDate: "اختر التاريخ",
    selectEndDate: "اختر تاريخ النهاية",
    tapLastDay: "اضغط على آخر يوم في النطاق",
    tapDay: "اضغط على يوم، أو على يومين لتحديد نطاق",
    previousMonth: "الشهر السابق",
    nextMonth: "الشهر التالي",
    today: "اليوم",
    applyRange: "تطبيق النطاق",
    applyDate: "تطبيق التاريخ",
  },

  photo: {
    addPhoto: "إضافة صورة",
    recognizeHint: "ساعدنا على التعرّف على حيوانك الأليف",
    takePhoto: "التقاط صورة",
    useCamera: "استخدم الكاميرا",
    chooseFromGallery: "الاختيار من المعرض",
    pickExisting: "اختر صورة موجودة لديك",
    cameraNeeded: "يلزم الوصول إلى الكاميرا",
    cameraNeededBody: "يُرجى السماح بالوصول إلى الكاميرا من إعدادات جهازك.",
    photosNeeded: "يلزم الوصول إلى الصور",
    photosNeededBody: "يُرجى السماح بالوصول إلى مكتبة الصور من إعدادات جهازك.",
    uploadFailed: "فشل الرفع",
    uploadFailedBody: "تعذّر رفع الصورة. يُرجى المحاولة مرة أخرى.",
    tooLargeTitle: "الصورة كبيرة جدًا",
    tooLargeBody: (mb: number) =>
      `حتى بعد تصغير هذه الصورة، يتجاوز حجمها ${mb} ميغابايت، لذا لا يمكن رفعها. يُرجى اختيار صورة أخرى.`,
    stages: {
      reading: "جارٍ التحضير…",
      uploading: "جارٍ الرفع…",
      finalizing: "جارٍ الإنهاء…",
      done: "تم!",
    },
  },

  editName: {
    title: "تعديل الاسم",
    subtitle: "كيف يناديك Petto",
    yourName: "اسمك",
    shownOnAccount: "يظهر في حسابك",
    firstName: "الاسم الأول",
    lastName: "اسم العائلة",
    lastNamePlaceholder: "اسم العائلة (اختياري)",
    firstNameRequired: "أدخل اسمك الأول على الأقل.",
  },

  petFacts: {
    species: {
      dog: "كلب",
      cat: "قطة",
      bird: "طائر",
      fish: "سمكة",
      rabbit: "أرنب",
      hamster: "هامستر",
      "guinea pig": "خنزير غينيا",
      turtle: "سلحفاة",
      snake: "ثعبان",
      lizard: "سحلية",
      frog: "ضفدع",
      parrot: "ببغاء",
      ferret: "نمس",
      chinchilla: "شنشيلة",
      hedgehog: "قنفذ",
      horse: "حصان",
      pig: "خنزير",
      goat: "ماعز",
      chicken: "دجاجة",
      duck: "بطة",
      reptile: "زاحف",
      other: "أخرى",
    },
    sex: {
      male: "ذكر",
      female: "أنثى",
    },
    activity: {
      low: "منخفض",
      moderate: "متوسط",
      high: "مرتفع",
    },
    activityDescribed: {
      low: "هادئ",
      moderate: "نشيط",
      high: "نشيط جدًا",
    },
    grooming: {
      none: "بدون",
      weekly: "أسبوعيًا",
      biweekly: "كل أسبوعين",
      monthly: "شهريًا",
    },
    ageMonths: (n: number) => count(n, MONTH, "nominative"),
    ageYears: (n: number) => count(n, YEAR_OF_AGE, "nominative"),
    ageWeeks: (n: number) => count(n, WEEK, "nominative"),
    /** "12 سنة و7 أشهر". */
    ageYearsMonths: (years: number, months: number) =>
      `${count(years, YEAR_OF_AGE, "nominative")} و${count(months, MONTH, "nominative")}`,
    ageAboutMonths: (min: number, max: number) => ageRange(min, max, MONTH),
    ageAboutYears: (min: number, max: number) => ageRange(min, max, YEAR_OF_AGE),
    /** "من 6 أشهر إلى سنتين تقريبًا". */
    ageAboutMonthsToYears: (months: number, years: number) =>
      `من ${count(months, MONTH, "oblique")} إلى ${count(years, YEAR_OF_AGE, "oblique")} تقريبًا`,
    estimated: (age: string) => `${age} (تقديري)`,
    stages: {
      puppy: "جرو",
      kitten: "هريرة",
      baby: "صغير",
      young: "شاب",
      adult: "بالغ",
      senior: "مُسِنّ",
    },
  },

  reminders: {
    promptTitle: (name: string) => `هل تريد تذكيرات لرعاية ${name}؟`,
    promptBody: (name: string) =>
      `سنُعلمك عندما يحين وقت إطعام ${name} أو الخروج في نزهة أو إعطاء الدواء، حتى عندما يكون PETTO مغلقًا.`,
    notNow: "ليس الآن",
    turnOn: "تفعيل",
    exactTitle: "هل تريد أن ترنّ التذكيرات في وقتها تمامًا؟",
    exactBody:
      "ليرنّ كل تذكير في دقيقته تمامًا حتى عندما يكون هاتفك في وضع السكون، يحتاج أندرويد إلى السماح لـ PETTO ضمن «المنبّهات والتذكيرات». بدون ذلك، قد يصل التذكير متأخرًا بضع دقائق.",
    openSettings: "فتح الإعدادات",
    onTimeLabel: "التذكيرات في وقتها",
    onTimeAllow: "السماح",
    channelName: "تذكيرات الرعاية",
    channelDescription: "الإطعام والنزهات والأدوية والمواعيد عند حلول وقتها، وأي تنبيهات مبكرة تضبطها",
    yourPet: "حيوانك الأليف",
    due: (type: CareType, pet: string, activity: string): string => {
      switch (type) {
        case "feeding":
          return `حان وقت إطعام ${pet}`;
        case "medication":
          return `حان وقت دواء ${pet}`;
        case "exercise":
          return isWalk(activity) ? `حان وقت نزهة ${pet}` : `حان وقت تمرين ${pet}`;
        case "grooming":
          return `حان وقت العناية بنظافة ${pet}`;
        case "appointment":
          return `حان موعد ${pet}`;
        default:
          return `تذكير بخصوص ${pet}`;
      }
    },
    headsUp: (type: CareType, pet: string, activity: string, when: string): string => {
      switch (type) {
        case "feeding":
          return `وجبة ${pet} ${when}`;
        case "medication":
          return `موعد دواء ${pet} ${when}`;
        case "exercise":
          return isWalk(activity) ? `نزهة ${pet} ${when}` : `تمرين ${pet} ${when}`;
        case "grooming":
          return `العناية بنظافة ${pet} ${when}`;
        case "appointment":
          return `موعد ${pet} ${when}`;
        default:
          return `نشاط قادم مع ${pet} ${when}`;
      }
    },
    inMinutes: (minutes: number) => `بعد ${duration(minutes, "oblique")}`,
    tomorrow: "غدًا",
    tip: (type: CareType, activity: string): string | null => {
      switch (type) {
        case "feeding":
          return "جهّز الطعام";
        case "medication":
          return "جهّز الجرعة";
        case "exercise":
          return isWalk(activity) ? "أحضر المقود" : "استعد للعب";
        case "grooming":
          return "جهّز الأدوات";
        case "appointment":
          return "انطلق مبكرًا لتصل في الموعد";
        default:
          return null;
      }
    },
    dueBody: (activity: string, time: string) => `${activity} · ${time}`,
    tomorrowBody: (activity: string, time: string) => `${activity} · غدًا الساعة ${time}`,
    atBody: (activity: string, time: string) => `${activity} الساعة ${time}`,
    withTip: (body: string, tip: string) => `${body} · ${tip}`,
  },

  healthRecords: {
    serverCopy: {
      vaccineDue: (vaccine: string) => `موعد جرعة ${vaccine}`,
      vaccination: (vaccine: string) => `تطعيم ${vaccine}`,
      vetVisit: (clinic: string | null) => (clinic ? `زيارة في ${clinic}` : "زيارة الطبيب البيطري"),
      spayNeuter: "عملية التعقيم",
      medicineCourse: (name: string) => name,
      medicineStart: (name: string) => `بدء العلاج: ${name}`,
      followUpVisit: (clinic: string | null) => (clinic ? `زيارة متابعة في ${clinic}` : "زيارة متابعة عند الطبيب البيطري"),
      instructionsLabel: "التعليمات (كما في المستند)",
      clinicLabel: "العيادة",
    },
    upload: {
      title: "أوراق الطبيب البيطري (اختياري)",
      hint: "بطاقات التطعيم، ملاحظات الطبيب، نتائج الفحوص",
      add: "إضافة أوراق بيطرية",
      addMore: "إضافة مستند آخر",
      limits: (max: number, mb: number) => `صور أو ملفات PDF · حتى ${max}، بحجم ${mb} ميغابايت لكلٍّ منها`,
      countLabel: (n: number, max: number) => `${n} من ${max}`,
      privacy: "تُحفظ المستندات بشكل خاص، ولا تُستخدم إلا لإنشاء ملف حيوانك وسجلاته.",
      sourceTitle: "إضافة أوراق بيطرية",
      sourceSubtitle: "صورة للصفحة، أو ملف PDF",
      sources: {
        camera: "التقاط صورة",
        cameraHint: "صوّر الصفحة مستوية وفي إضاءة جيدة",
        gallery: "الاختيار من الصور",
        galleryHint: "صور مستندات التقطتها من قبل",
        files: "اختيار ملف",
        filesHint: "ملف PDF أو صورة من ملفاتك",
      },
      status: {
        preparing: "جارٍ التجهيز…",
        uploading: (percent: number) => `جارٍ الرفع… ${percent}%`,
        done: "تم الرفع",
      },
      errors: {
        offline: "أنت غير متصل بالإنترنت. ملفاتك الأخرى ونصك محفوظة؛ اضغط «إعادة المحاولة» عند عودة الاتصال.",
        too_large: (mb: number) => `حجم هذا الملف أكبر من ${mb} ميغابايت. صورة للصفحة تفي بالغرض.`,
        unsupported_type: "يمكن إضافة الصور وملفات PDF فقط.",
        too_many: (max: number) => `الحد الأقصى للحيوان الواحد هو ${max} مستندات.`,
        invalid_file: "تعذّرت إضافة هذا الملف. جرّب صورة للصفحة بدلًا منه.",
        failed: "لم يُرفع هذا المستند. اضغط «إعادة المحاولة».",
      },
      retry: "إعادة المحاولة",
      retryLabel: (name: string) => `إعادة رفع ${name}`,
      removeLabel: (name: string) => `إزالة ${name}`,
      waiting: "ننتظر انتهاء رفع مستنداتك…",
      limitTitle: "هذا هو الحد الأقصى",
      cantAddTitle: "تعذّرت إضافة هذا الملف",
    },
    limits: {
      dailyTitle: "اكتفينا من القراءة لهذا اليوم",
      dailyBody: "يقرأ PETTO حتى 20 مستندًا في اليوم. يمكنك المتابعة الآن من دونها، وإضافتها إلى السجل الصحي لاحقًا.",
      continueWithout: "المتابعة من دون مستندات",
    },
    offline: {
      title: "أنت غير متصل بالإنترنت",
      body: "يتطلب هذا اتصالًا بالإنترنت. تحقّق من اتصالك ثم حاول مرة أخرى.",
    },
    loading: {
      readingDocuments: (n: number, total: number) =>
        total === 1 ? "جارٍ قراءة مستندك…" : `جارٍ قراءة مستنداتك… (${n} من ${total})`,
      readingDescription: "جارٍ قراءة وصفك…",
      checkingAnswers: "جارٍ مراجعة إجاباتك…",
      puttingTogether: "جارٍ جمع كل المعلومات…",
    },
    addDocuments: {
      title: "إضافة مستندات",
      addFirst: "إضافة مستندات بيطرية",
      intro: (name: string) =>
        `أضف بطاقات تطعيم ${name} أو ملاحظات الطبيب البيطري أو الوصفات الطبية. يقرؤها PETTO ويعرض لك ما وجده.`,
      read: "قراءة المستندات",
      reviewFirstTitle: "تراجع كل شيء أولًا",
      reviewFirstBody: "لا يُضاف شيء إلى السجل الصحي أو الملف الشخصي أو التذكيرات قبل أن تؤكّده.",
      reviewIntro: "إليك ما تقوله مستنداتك. ألغِ تحديد أي شيء غير صحيح أو عدّله.",
      profileHint: "تذكر مستنداتك شيئًا عن هذه البيانات. اختر ما تريد الاحتفاظ به.",
      documentAdds: "يذكر مستندك هذه المعلومة. هل تريد إضافتها؟",
      leaveEmpty: "اتركه فارغًا",
      notSet: "غير محدد",
      fieldLabels: {
        name: "الاسم",
        species: "النوع",
        breed: "السلالة",
        birthdate: "تاريخ الميلاد",
        sex: "الجنس",
        weightKg: "الوزن",
        activityLevel: "مستوى النشاط",
        diet: "النظام الغذائي",
        allergies: "الحساسية",
        notes: "ملاحظات",
      },
      save: "إضافة إلى السجل الصحي",
      nothingNew: "لم نجد أي معلومات جديدة في هذه المستندات. ستبقى محفوظة في السجل الصحي على أي حال.",
      readFailed: "تعذّرت قراءة هذه المستندات. يُرجى المحاولة مرة أخرى بعد قليل.",
      saveFailed: "تعذّر الحفظ. يُرجى المحاولة مرة أخرى.",
      reminderInPast: "أحد التذكيرات في يوم قد مضى. غيّر تاريخه أو ألغِ تحديده.",
      limitTitle: "هذا كل شيء لهذا اليوم",
      dailyLimit: (n: number) =>
        `يقرأ PETTO ما يصل إلى ${arabicCount(n, {
          zero: "# مستند",
          one: "مستند واحد",
          two: "مستندَين",
          few: "# مستندات",
          many: "# مستندًا",
          other: "# مستند",
        })} في اليوم. يُرجى المحاولة مرة أخرى غدًا.`,
    },
    sections: {
      profile: "الملف الشخصي",
      health: "السجل الصحي",
      reminders: "التذكيرات",
    },
    review: {
      filledFromDocuments: "مُكمَّل من مستنداتك",
      bornOn: (date: string, age: string) => `وُلد في ${date} (${age})`,
      ageMismatchTitle: "هل هذا المستند لهذا الحيوان؟",
      ageMismatchBody: (estimate: string, documentText: string) =>
        `يشير وصفك إلى عمر ${estimate}، لكن المستند يقول إنه ${documentText}.`,
      useDocumentDate: (documentText: string) => `اعتماد المستند: ${documentText}`,
      keepEstimate: (estimate: string) => `الإبقاء على التقدير: ${estimate}`,
      estimateReplaced: (estimate: string) => `يذكر مستندك التاريخ الدقيق (بدلًا من ${estimate}).`,
      healthHint: "قرأناه من أوراقك. ألغِ تحديد ما ليس صحيحًا.",
      remindersHint: "تُضاف التذكيرات المحددة إلى رعاية حيوانك.",
      fromDocument: (name: string) => `من ${name}`,
      viewSource: (name: string) => `عرض الأصل، ${name}`,
      aDocument: "مستندك",
      pleaseCheck: "يُرجى التحقق",
      pleaseCheckReason: (reason: string) => `يُرجى التحقق: ${reason}`,
      changedFrom: (value: string) => `حُدِّث من مستندك (كان: ${value}).`,
      undo: "تراجع",
      conflict: "يذكر مستندك شيئًا مختلفًا. أيهما الصحيح؟",
      keepYours: (value: string) => `الإبقاء على ${value}`,
      useDocument: (value: string) => `استخدام ${value}`,
      pickOne: "مستنداتك غير متفقة. أيها الصحيح؟",
      include: (kind: string, title: string) => `تضمين ${kind}: ${title}`,
      includeReminder: (title: string) => `إضافة تذكير: ${title}`,
      editItem: (title: string) => `تعديل ${title}`,
      asWritten: "منسوخ كما هو مكتوب في المستند",
      writtenAs: (field: string, raw: string) => `${field}: مكتوب «${raw}»`,
      addDateYourself: "لم نتمكن من معرفة اليوم بالضبط. اضغط «تعديل» لإضافته.",
      pickDate: "يمكن قراءة هذا التاريخ بطريقتين. أيهما الصحيح؟",
      pickDateFirst: "اختر التاريخ أولًا",
      reminderWhen: (date: string, times: string[]) => `${date} · ${times.join("، ")}`,
      repeats: "كل يوم",
      repeatsUntil: (date: string) => `كل يوم حتى ${date}`,
      timesSuggested: "الأوقات مقترحة: طابقها مع التعليمات.",
      editReminder: "تعديل التذكير",
      reminderTitle: "الاسم",
      reminderDate: "التاريخ",
      reminderTime: (n: number, total: number) => (total === 1 ? "الوقت" : `الوقت ${n}`),
      couldntRead: (n: number) =>
        n === 1
          ? "تعذّرت علينا قراءة هذا المستند"
          : `تعذّرت علينا قراءة ${arabicCount(n, {
              zero: "# مستند",
              one: "مستند واحد",
              two: "مستندين",
              few: "# مستندات",
              many: "# مستندًا",
              other: "# مستند",
            })}`,
      couldntReadAll: "تعذّرت علينا قراءة مستنداتك",
      couldntReadHint: "كل ما عدا ذلك موجود هنا. يمكنك إضافة تفاصيلها إلى السجل الصحي بنفسك لاحقًا.",
      descriptionFailed: "تعذّرت علينا قراءة وصفك، لذا فهذه التفاصيل مأخوذة من مستنداتك.",
      nothingFound: "لم نجد تفاصيل صحية في مستنداتك، لكنها ستبقى محفوظة في السجل الصحي.",
    },
    reasons: {
      low_confidence: "صعبة القراءة في الصفحة",
      ambiguous_date: "يمكن قراءة هذا التاريخ بطريقتين",
      two_digit_year: "السنة مكتوبة برقمين",
      date_mismatch: "طابِق هذا التاريخ مع الصفحة",
      unreadable_parts: "تعذّرت قراءة جزء من الصفحة",
      documents_disagree: "مستنداتك غير متفقة",
      not_verbatim: "طابِق هذه التعليمات مع الصفحة",
      past_date: "هذا التاريخ قد مضى",
      far_future: "هذا التاريخ بعيد على نحو غير معتاد",
      age_mismatch: "هذا العمر لا يتوافق مع العمر الموصوف",
      implausible_date: "تاريخ في المستند لا يمكن أن يخص هذا الحيوان",
    },
    dateFields: {
      dateGiven: "تاريخ الإعطاء",
      nextDue: "موعد الجرعة التالية",
      startDate: "تاريخ البدء",
      date: "التاريخ",
      followUpDate: "المتابعة",
    },
    kinds: {
      vaccination: "تطعيم",
      medication: "دواء",
      allergy: "حساسية",
      condition: "حالة صحية",
      vet_visit: "زيارة بيطرية",
      vet_contact: "الطبيب البيطري",
      microchip: "شريحة إلكترونية",
      spay_neuter: "التعقيم",
    },
    fields: {
      vaccineName: "اللقاح",
      dateGiven: "تاريخ الإعطاء",
      nextDue: "موعد الجرعة التالية",
      clinic: "العيادة",
      medicineName: "الدواء",
      instructions: "التعليمات كما هي مكتوبة",
      startDate: "تاريخ البدء",
      endDate: "تاريخ الانتهاء",
      name: "الاسم",
      notes: "ملاحظات",
      visitDate: "التاريخ",
      reason: "السبب",
      followUp: "زيارة المتابعة",
      vetName: "الطبيب البيطري",
      phone: "الهاتف",
      address: "العنوان",
      chipNumber: "رقم الشريحة",
      spayed: "هل هو معقَّم؟",
      spayDate: "التاريخ",
      yes: "نعم",
      no: "لا",
      spayedYes: "معقَّم",
      spayedNo: "غير معقَّم",
    },
    given: (date: string) => `أُعطي في ${date}`,
    due: (date: string) => `الجرعة التالية في ${date}`,
    wasDue: (date: string) => `كان موعدها في ${date}`,
    started: (date: string) => `بدأ في ${date}`,
    followUpOn: (date: string) => `المتابعة في ${date}`,
    entrySheet: {
      addTitle: "إضافة إلى السجل الصحي",
      editTitle: "تعديل",
      kindTitle: "ماذا تريد أن تضيف؟",
      medicineNote: "اكتب التعليمات تمامًا كما أعطاك إياها الطبيب البيطري. لا يقترح PETTO أي جرعة ولا يغيّرها أبدًا.",
      nameNeeded: "يُرجى إدخال الاسم أولًا.",
    },
    viewer: {
      failedTitle: "تعذّر فتح المستند",
      failedBody: "تحقّق من اتصالك ثم حاول مرة أخرى.",
    },
    report: {
      export: "تصدير بصيغة PDF",
      preparing: "جارٍ إعداد ملف PDF…",
      failed: "تعذّر إنشاء ملف PDF. يُرجى المحاولة مرة أخرى.",
      needsUpdate: "حدِّث تطبيق PETTO لتتمكّن من تصدير السجل الصحي بصيغة PDF.",
      shareTitle: (name: string) => `السجل الصحي لـ${name}`,
      fileName: (name: string) => `${name} - السجل الصحي`,
      documentTitle: "السجل الصحي",
      issuedOn: (date: string) => `صدر في ${date}`,
      reference: "المرجع",
      identity: "بيانات الحيوان",
      species: "النوع",
      breed: "السلالة",
      sex: "الجنس",
      born: "تاريخ الميلاد",
      age: "العمر",
      weight: "الوزن",
      weightKg: (kg: string) => `${kg} كغ`,
      microchip: "الشريحة الإلكترونية",
      neutered: "التعقيم",
      yes: "نعم",
      no: "لا",
      owner: "المالك",
      notRecorded: "غير مسجَّل",
      overview: "نظرة عامة",
      nextDue: "الموعد القادم",
      nothingDue: "لا مواعيد قادمة",
      medicines: "الأدوية",
      allergiesConditions: "الحساسية والحالات الصحية",
      vetContact: "الطبيب البيطري",
      vaccine: "اللقاح",
      given: "تاريخ الإعطاء",
      nextDose: "الجرعة القادمة",
      clinic: "العيادة",
      status: "الحالة",
      date: "التاريخ",
      reason: "السبب",
      followUp: "المراجعة",
      notes: "ملاحظات",
      medicine: "الدواء",
      instructions: "طريقة الاستعمال",
      period: "المدة",
      phone: "الهاتف",
      address: "العنوان",
      vet: "الطبيب",
      fromDocument: "من مستند",
      none: "لا شيء مسجَّل.",
      vetStamp: "ختم الطبيب البيطري وتوقيعه",
      disclaimer:
        "أعدّ المالك هذا السجل في تطبيق PETTO، ويتضمّن معلومات مأخوذة من مستنداته البيطرية. وهو ملخّص وليس شهادة بيطرية.",
      generatedBy: "أُنشئ باستخدام PETTO",
    },
    screen: {
      title: "السجلات الصحية",
      noPet: "أضف حيوانًا أليفًا لتبدأ سجله الصحي.",
      emptyTitle: (name: string) => `السجل الصحي لـ${name}`,
      emptyBody: "ستظهر هنا التطعيمات والأدوية والحساسية والزيارات البيطرية. اضغط «إضافة» للبدء.",
      healthCard: "البطاقة الصحية",
      profileAllergies: "الحساسية (من الملف الشخصي)",
      emptyHealthCard: "لا توجد بعدُ حساسية أو حالات صحية أو أدوية أو بيانات طبيب بيطري.",
      vaccinations: "التطعيمات",
      emptyVaccinations: "لم تُسجَّل أي تطعيمات بعد.",
      vetVisits: "الزيارات البيطرية",
      emptyVisits: "لم تُسجَّل أي زيارات بعد.",
      documents: "المستندات",
      emptyDocuments: "بطاقات التطعيم وملاحظات الطبيب البيطري والوصفات الطبية: يقرؤها PETTO نيابةً عنك.",
      add: "إضافة",
      addTo: (section: string) => `إضافة إلى ${section}`,
      editHint: "يفتحه للتعديل",
      fromDocument: "من مستند",
      openSource: "من مستند. يفتح الأصل",
      remindMe: "ذكّرني",
      reminderOn: (date: string) => `التذكير في ${date}`,
      openDocument: (name: string) => `فتح ${name}`,
      documentHint: "اضغط مطولًا للحذف",
      deleteDocumentLabel: (name: string) => `حذف ${name}`,
      deleteDocumentTitle: "حذف هذا المستند؟",
      deleteDocumentBody: (name: string) => `سيُحذف ${name} نهائيًا، ويبقى ما قُرئ منه في السجل الصحي.`,
      deleteEntryTitle: "حذف هذا العنصر؟",
      deleteEntryBody: "ستتم إزالته من السجل الصحي.",
      reminderLeftTitle: (n: number) => (n === 1 ? "حذف تذكيره أيضًا؟" : n === 2 ? "حذف تذكيرَيه أيضًا؟" : "حذف تذكيراته أيضًا؟"),
      reminderLeftBody: (n: number) =>
        n === 1
          ? "كان لهذا العنصر تذكير في رعاية حيوانك."
          : n === 2
            ? "كان لهذا العنصر تذكيران في رعاية حيوانك."
            : `كانت لهذا العنصر ${count(n, REMINDER, "nominative")} في رعاية حيوانك.`,
      dateMovedTitle: "تغيّر التاريخ",
      dateMovedBody:
        "ما زال التذكير على التاريخ القديم. هل تريد حذفه؟ يمكنك الضغط على «ذكّرني» من جديد للتاريخ الجديد.",
      keepReminder: "الإبقاء عليه",
      removeReminder: "حذف",
      saveFailed: "حدث خطأ ما. يُرجى المحاولة مرة أخرى.",
      statVaccines: "التطعيمات",
      statVisits: "زيارات الطبيب",
      statDocuments: "المستندات",
      comingUp: "القادم",
      allClear: "لا شيء مستحق قريبًا",
      allClearBody: "سيظهر هنا موعد التطعيم القادم أو المراجعة القادمة لدى الطبيب البيطري.",
      startBody: "أضف تطعيمًا أو زيارة للطبيب البيطري أو دواءً، وسيظهر هنا ما هو مستحق بعد ذلك.",
      followUp: "مراجعة لدى الطبيب البيطري",
      dueToday: "مستحق اليوم",
      dueTomorrow: "مستحق غدًا",
      dueInDays: (days: number) => `بعد ${count(days, DAY, "oblique")}`,
      overdueByDays: (days: number) => `فات موعده منذ ${count(days, DAY, "oblique")}`,
      quickAdd: "إضافة سريعة",
      more: "المزيد",
      upToDate: "ساري",
      dueSoon: "يحين قريبًا",
      overdue: "متأخر",
      addFirstVaccination: "أضف أول تطعيم",
      addFirstVisit: "أضف أول زيارة للطبيب البيطري",
      addFirstCard: "أضف الحساسية أو الأدوية أو بيانات الطبيب البيطري",
    },
  },

  suggestions: {
    breakfast: "الفطور",
    lunch: "الغداء",
    dinner: "العشاء",
    morningWalk: "نزهة الصباح",
    middayWalk: "نزهة الظهيرة",
    eveningWalk: "نزهة المساء",
    trainingSession: "جلسة تدريب",
    playSession: "جلسة لعب",
    playTime: "وقت اللعب",
    playAttention: "لعب واهتمام",
    brushing: "تمشيط الفرو",
    teethBrushing: "تنظيف الأسنان",
    nailTrim: "قصّ الأظافر",
    bath: "الاستحمام",
    earCheck: "تنظيف الأذنين",
    fleaTickCheck: "فحص البراغيث والقراد",
    healthCheck: "فحص صحي منزلي",
    weighIn: "الوزن الأسبوعي",
    morningFeed: "وجبة الصباح",
    eveningFeed: "وجبة المساء",
    morningFeeding: "إطعام الصباح",
    eveningFeeding: "إطعام المساء",
    feeding: "إطعام",
    freshWater: "ماء نظيف",
    waterCheck: "تفقّد الماء",
    litterBoxClean: "تنظيف صندوق الفضلات",
    litterDeepClean: "تغيير الرمل بالكامل",
    freshVegetables: "خضروات طازجة",
    outOfCageTime: "وقت خارج القفص",
    bedtimeCageCover: "وقت النوم: غطِّ القفص",
    birdBath: "وقت الاستحمام",
    foragingTraining: "البحث عن الطعام والتدريب",
    cageCleaning: "تنظيف القفص",
    tankCheck: "تفقّد الحوض",
    partialWaterChange: "تغيير جزئي للماء",
    waterTest: "فحص جودة الماء",
    filterClean: "تنظيف الفلتر",
    morningHay: "تبن وحبيبات الصباح",
    hayFeeding: "تقديم التبن",
    eveningVegetables: "خضروات المساء",
    morningVeggies: "خضروات وحبيبات الصباح",
    eveningHayVeggies: "تبن وخضروات المساء",
    pelletsHay: "حبيبات وتبن",
    freeRoam: "وقت التجوّل الحر",
    floorTime: "وقت خارج القفص",
    cageSpotClean: "تنظيف سريع للقفص",
    cageDeepClean: "تنظيف شامل للقفص",
    enclosureCheck: "تفقّد الحرارة والرطوبة",
    spotClean: "تنظيف سريع",
    enclosureDeepClean: "تنظيف شامل للمسكن",
    freshGreens: "خضار ورقية طازجة",
    insectFeeding: "وجبة الحشرات",
    warmBath: "حمّام دافئ",
    mistingFreshWater: "رشّ الرذاذ وماء نظيف",
    beddingClean: "غسل الفراش",
    dustBath: "حمّام الرمل",
    wheelSpotClean: "تنظيف العجلة والقفص",
    hoofPicking: "تنظيف الحوافر",
    turnout: "الرعي والتمرين",
    muckOut: "تنظيف الإسطبل",
    groomingSession: "العناية بالفرو",
    farrierVisit: "زيارة البيطار",
    outdoorRooting: "وقت النبش في الخارج",
    skinCare: "العناية بالجلد والتمشيط",
    hoofTrim: "تقليم الحوافر",
    browseTime: "وقت الرعي",
    stallCleaning: "تنظيف الحظيرة",
    mineralCheck: "تزويد الأملاح المعدنية",
    openCoop: "فتح القنّ",
    closeCoop: "الإغلاق ليلًا",
    collectEggs: "جمع البيض",
    scratchTreats: "حبوب ومكافآت",
    coopClean: "تنظيف القنّ",
    poolRefresh: "تغيير ماء الحوض",
    shelterClean: "تنظيف المأوى",
    habitatClean: "تنظيف المسكن",
    medication: "دواء",
  },

  toast: {
    dismissHint: "اضغط للإغلاق",
    activityAdded: "تمت إضافة النشاط",
    activityAddFailed: "تعذّرت إضافة النشاط",
    activityUpdated: "تم تحديث النشاط",
    activityUpdateFailed: "تعذّر تحديث النشاط",
    activityGone: "تم إنجازه أو حذفه مسبقًا",
    activityDeleted: "تم حذف النشاط",
    activityDeleteFailed: "تعذّر حذف النشاط",
    chatCleared: "تم مسح المحادثة",
    chatClearFailed: "تعذّر مسح المحادثة",
    petSwitched: (name: string) => `تم التبديل إلى ${name}`,
    petSaved: "تم تحديث الملف",
    petSaveFailed: "تعذّر حفظ التعديلات",
    petDeleted: "تم حذف الحيوان",
    petDeleteFailed: "تعذّر حذف الحيوان",
    offline: "أنت غير متصل بالإنترنت",
  },

  offline: {
    banner: "أنت غير متصل بالإنترنت. ستُزامَن تغييراتك لاحقًا.",
    syncing: "عاد الاتصال، جارٍ المزامنة…",
    needsConnectionTitle: "أنت غير متصل بالإنترنت",
    needsConnectionBody:
      "يتطلّب هذا اتصالًا بالإنترنت. لا يزال بإمكانك تسجيل الأنشطة كمنجزة أو تخطّيها.",
    noPetsTitle: "أنت غير متصل بالإنترنت",
    noPetsBody:
      "اتصل بالإنترنت لتحميل حيواناتك الأليفة. بعد ذلك، يعمل PETTO دون اتصال أيضًا.",
    noDayBody:
      "اتصل بالإنترنت لتحميل يوم هذا الحيوان الأليف. بعد ذلك، يبقى متاحًا دون اتصال.",
    historyOffline:
      "يحتاج السجلّ إلى اتصال بالإنترنت. ما تسجّله في الصفحة الرئيسية يُزامَن عند عودة الاتصال.",
    assistantOffline: "يحتاج المساعد إلى اتصال بالإنترنت.",
  },

  plus: {
    name: "PETTO Plus",
    badge: "Plus",
    withPlus: (label: string) => `${label}، ضمن Plus`,
    seePlus: "اكتشف Plus",
    upgrade: "الترقية إلى Plus",
    price: (amount: number) => `${amount.toFixed(2)} دولار`,

    paywall: {
      title: "PETTO Plus",
      subtitle: "مساحة أكبر لكل حيوان أليف ترعاه",
      close: "إغلاق Plus",
      reasons: {
        pets: (free: number, plus: number) =>
          `الحد في الخطة المجانية ${petsCount(free)}، ومع Plus يمكنك إضافة ما يصل إلى ${petsCount(plus, true)}.`,
        assistantMessagesPerDay: (free: number, plus: number) =>
          `استخدمت رسائل اليوم المجانية، وعددها ${messagesCount(free)}. مع Plus تحصل على ${messagesCount(plus, true)} يوميًا.`,
        documentsPerPet: (free: number, plus: number) =>
          `تحفظ الخطة المجانية ما يصل إلى ${documentsCount(free, true)} لكل حيوان أليف، ويحفظ Plus ما يصل إلى ${documentsCount(plus, true)}.`,
        documentReadsPerDay: (free: number, plus: number) =>
          `تقرأ الخطة المجانية ما يصل إلى ${documentsCount(free, true)} يوميًا، ويقرأ Plus ما يصل إلى ${documentsCount(plus, true)}.`,
        healthReportExport: () => "مشاركة السجل الصحي بصيغة PDF ميزة من ميزات Plus.",
      },
      benefitsTitle: "ما يضيفه Plus",
      benefits: {
        pets: (n: number) => `ما يصل إلى ${petsCount(n, true)}`,
        petsDetail: (free: number) => `الخطة المجانية: ${petsCount(free)}`,
        assistant: (n: number) => `${messagesCount(n)} إلى المساعد يوميًا`,
        assistantDetail: (free: number) => `بدلًا من ${free}`,
        documents: (perPet: number) => `ما يصل إلى ${documentsCount(perPet, true)} بيطرية لكل حيوان أليف`,
        documentsDetail: (reads: number) => `ويقرأ لك PETTO ما يصل إلى ${documentsCount(reads, true)} يوميًا`,
        pdf: "السجل الصحي بصيغة PDF",
        pdfDetail: "لمشاركته مع الطبيب البيطري أو جليس الحيوانات أو فندق الحيوانات",
      },
      alwaysFreeTitle: "مجاني دائمًا",
      alwaysFreeBody:
        "خطط الرعاية والتذكيرات والتأجيل وتسجيل الإنجاز والتخطي والسجل وسجلاتك الصحية تبقى مجانية في كل الخطط.",
      choosePlan: "اختر خطتك",
      annual: "سنوي",
      monthly: "شهري",
      perMonth: (price: string) => `${price} شهريًا`,
      perYear: (price: string) => `${price} سنويًا`,
      save: (percent: number) => `وفّر ${percent}%`,
      freeTrial: (days: number) => `تجربة مجانية لمدة ${daysCount(days, true)}`,
      startTrial: "ابدأ التجربة المجانية",
      subscribe: "اشترك",
      renewalTrial: (days: number, price: string) =>
        `مجانًا لمدة ${daysCount(days, true)}، ثم ${price} سنويًا. ألغِ الاشتراك قبل انتهاء التجربة ولن يُخصم منك أي مبلغ.`,
      renewalAnnual: (price: string) => `${price} سنويًا، ويتجدد تلقائيًا إلى أن تلغيه.`,
      renewalMonthly: (price: string) => `${price} شهريًا، ويتجدد تلقائيًا إلى أن تلغيه.`,
      restore: "استعادة المشتريات",
      mockTitle: "شراء تجريبي",
      mockBody: "نسخة التطوير: لا يُدفع أي مبلغ. يمرّ Plus عبر المسار الحقيقي نفسه.",
    },

    screen: {
      headline: "مساحة أكبر لكل حيوان أليف",
      intro: "يمنحك Plus رسائل أكثر إلى المساعد ومستندات بيطرية أكثر لكل حيواناتك، وسجلًا صحيًا يمكنك مشاركته.",
      compareTitle: "المجانية وPlus جنبًا إلى جنب",
      free: "مجاني",
      plus: "Plus",
      included: "مشمول",
      notIncluded: "غير مشمول",
      compare: {
        pets: "الحيوانات الأليفة",
        assistant: "رسائل المساعد يوميًا",
        documents: "المستندات البيطرية لكل حيوان",
        reads: "المستندات المقروءة يوميًا",
        pdf: "السجل الصحي بصيغة PDF",
        care: "خطط الرعاية والتذكيرات",
      },
      compareRow: (feature: string, free: string, plus: string) => `${feature}: المجانية، ${free}. Plus، ${plus}.`,
      perYearShort: "سنويًا",
      perMonthShort: "شهريًا",
      bestValue: "القيمة الأفضل",
      billedYearly: (perMonth: string) => `${perMonth} شهريًا فقط، تُدفع مرة واحدة في السنة`,
      billedMonthly: "يُدفع كل شهر",
      saveLong: (percent: number) => `وفّر ${percent}% مقارنةً بالاشتراك الشهري`,
      everythingInPlus: "كل ما يتضمنه Plus",
      cancelAnytime: "يمكنك الإلغاء في أي وقت",
      noCommitment: "دون التزام طويل",
      trialTitle: "كيف تعمل تجربتك المجانية",
      payTitle: "كيف ستدفع",
      today: "اليوم",
      anytime: "في أي وقت",
      trialToday: "يُفعَّل Plus",
      trialTodayBody: "لا شيء تدفعه اليوم.",
      trialEnds: "تنتهي تجربتك",
      trialEndsBody: (price: string) => `بعدها ${price} للسنة، ما لم تلغِ الاشتراك قبل ذلك.`,
      payToday: (price: string) => `تدفع ${price}`,
      payTodayBody: "يُفعَّل Plus فورًا.",
      everyYear: "كل سنة",
      everyMonth: "كل شهر",
      renewsBody: (price: string) => `يتجدد بسعر ${price} إلى أن تلغيه.`,
      cancelTitle: "ألغِ ببضع نقرات",
      cancelBody: "من الحساب ← إدارة الاشتراك. تبقى حيواناتك الأليفة وتذكيراتها دائمًا.",
      ctaNoteTrial: (days: number, price: string) =>
        `مجانًا لمدة ${daysCount(days, true)}، ثم ${price} سنويًا. يمكنك الإلغاء في أي وقت.`,
      ctaNoteAnnual: (price: string) => `${price} سنويًا. يمكنك الإلغاء في أي وقت.`,
      ctaNoteMonthly: (price: string) => `${price} شهريًا. يمكنك الإلغاء في أي وقت.`,
      restore: "استعادة",
      careStaysFree: "خطط الرعاية والتذكيرات مجانية دائمًا.",
      stepOf: (step: number, total: number) => `الخطوة ${step} من ${total}`,
    },

    chatCard: {
      detail: "مساحة أكبر لكل حيواناتك الأليفة",
      seePlans: "عرض الخطط والأسعار",
      activeTitle: "أنت مشترك في PETTO Plus",
      prices: (annual: string, monthly: string) => `${annual} سنويًا أو ${monthly} شهريًا`,
    },
    flow: {
      submitting: "لحظة من فضلك…",
      activatingTitle: "جارٍ تفعيل Plus…",
      activatingBody: "يستغرق ذلك بضع ثوانٍ.",
      updatingTitle: "جارٍ تحديث خطتك…",
      welcomeTitle: "مرحبًا بك في Plus",
      welcomeTrial: (date: string) => `تستمر تجربتك المجانية حتى ${date}. كل ما يضيفه Plus جاهز الآن.`,
      welcome: (date: string) => `يتجدد Plus في ${date}. كل ما يضيفه جاهز الآن.`,
      continue: "متابعة",
      slowTitle: "يستغرق الأمر وقتًا أطول من المعتاد",
      slowBody: "التغيير في طريقه إليك. تحقّق مرة أخرى بعد قليل، وسيظهر أيضًا في حسابك.",
      checkAgain: "تحقّق مرة أخرى",
      failedTitle: "لم يُفعَّل Plus بعد",
      failedOffline: "تحقّق من اتصالك وحاول مرة أخرى. لم يُخصم أي مبلغ.",
      failedUnavailable: "حال أمرٌ دون إتمام العملية. يُرجى المحاولة بعد قليل. لم يُخصم أي مبلغ.",
      failedNotApplied: "تعذّر تفعيل Plus هذه المرة. لم يُخصم أي مبلغ.",
      restoreTitle: "استعادة المشتريات",
      restoredPlus: (date: string) => `اشتراكك في Plus فعّال حتى ${date}.`,
      restoredNone: "لا يوجد اشتراك في Plus على هذا الحساب. إن كنت قد اشتركت بحساب آخر، فسجّل الدخول به.",
      resetTitle: "العودة إلى الخطة المجانية",
      resetBody: "خطتك مجانية من جديد. حيواناتك الأليفة وخطط رعايتها وتذكيراتها كلها باقية.",
    },

    manage: {
      title: "إدارة الاشتراك",
      currentPlan: "الخطة الحالية",
      plan: (annual: boolean) => (annual ? "Plus، سنوي" : "Plus، شهري"),
      trialUntil: (date: string) => `تجربة مجانية حتى ${date}`,
      renewsOn: (date: string) => `يتجدد في ${date}`,
      plusUntil: (date: string) => `Plus حتى ${date}`,
      cancel: "إلغاء الاشتراك",
      cancelTitle: "إلغاء Plus؟",
      cancelBody: (date: string) =>
        `ستحتفظ بـ Plus حتى ${date}. بعد ذلك تبقى حيواناتك الأليفة وخطط رعايتها وتذكيراتها كلها، ولا يعود إلى الخطة المجانية إلا ما يضيفه Plus.`,
      keep: "الإبقاء على Plus",
      canceledTitle: "أُلغي الاشتراك",
      canceledBody: (date: string) => `أُوقف التجديد التلقائي. لديك Plus حتى ${date}.`,
      subscribeAgain: "الاشتراك من جديد",
      mockNote: "اشتراك تجريبي: يُدار من هنا ما دامت الفوترة قيد التطوير.",
      storeNote: "يُدار اشتراكك من حسابك في App Store أو Google Play.",
      openStore: (ios: boolean) => (ios ? "إدارة الاشتراك في App Store" : "إدارة الاشتراك في Google Play"),
    },

    card: {
      title: "خطتك",
      free: "الخطة المجانية",
      freeSummary: (pets: number, messages: number) =>
        `${petsCount(pets)} و${messagesCount(messages)} إلى المساعد يوميًا`,
      plusSummary: (pets: number, messages: number) =>
        `ما يصل إلى ${petsCount(pets, true)} و${messagesCount(messages, true)} إلى المساعد يوميًا`,
      seePlus: "اكتشف ما يضيفه Plus",
      manage: "إدارة الاشتراك",
      restore: "استعادة المشتريات",
      devReset: "العودة إلى الخطة المجانية (للتطوير)",
    },

    settingsRow: "PETTO Plus",
    free: "مجاني",
    active: "مفعّل",

    assistantLimitNote: (plus: number) =>
      `استخدمت رسائل اليوم المجانية. مع Plus تحصل على ${messagesCount(plus, true)} يوميًا.`,
    documentsWithPlus: (n: number) => `ما يصل إلى ${documentsCount(n, true)} مع Plus`,
    documentsFreeNote: (n: number) => `الحد في الخطة المجانية ${documentsCount(n)} لكل حيوان أليف`,
    limits: {
      documentsPerPet: (n: number) =>
        `الحد في الخطة المجانية ${documentsCount(n)} لكل حيوان أليف، ويتّسع Plus لأكثر من ذلك.`,
    },

    deleteNote:
      "حذف حسابك لا يلغي اشتراكًا اشتريته من App Store أو Google Play. ألغِه من هناك أولًا، وستجد في الحساب ← إدارة الاشتراك أين تفعل ذلك.",
    deleteNoteShort: "لا يلغي اشتراك المتجر: ألغِه أولًا من الحساب.",
  },

  widget: {
    dailyName: "رعاية اليوم",
    dailyDescription: "رعاية حيوانك الأليف لهذا اليوم. ضع علامة على كل مهمة عند إنجازها.",
    nextName: "الرعاية التالية",
    nextDescription: "ما يحتاجه حيوانك الأليف تاليًا، بنظرة سريعة.",
    setUp: "افتح PETTO لإعداد هذه الأداة.",
    todaysCare: "رعاية اليوم",
    next: "التالي",
    waitingToSync: "بانتظار المزامنة",
    nothingToday: "لا شيء مخطط له اليوم",
    markDone: (title: string) => `تحديد «${title}» كمكتمل`,
    done: (title: string) => `${title}، تم`,
    doneWaiting: (title: string) => `${title}، تم، بانتظار المزامنة`,
    skipped: (title: string) => `${title}، تم التخطي`,
    switchPet: "تبديل الحيوان الأليف",
    openAssistant: "اسأل المساعد",
    openHome: "فتح PETTO",
    signedOut: "سجّل الدخول إلى PETTO لترى يوم حيوانك الأليف.",
    signInTitle: "يوم حيوانك الأليف في لمحة",
    signInBody: "سجّل الدخول لترى رعاية اليوم وتضع علامة على كل مهمة من هنا.",
    signInAction: "تسجيل الدخول",
    noPet: "أضف حيوانًا أليفًا في PETTO لترى يومه هنا.",
    notLoaded: (pet: string) => `افتح PETTO لتحميل يوم ${pet}.`,
    loading: "جارٍ تحميل يوم حيوانك الأليف…",
    loadingPet: (pet: string) => `جارٍ تحميل يوم ${pet}…`,
    stale: (pet: string) => `افتح PETTO لتحديث يوم ${pet}.`,
  },

  emails: {
    hello: (name: string | null) => (name ? `مرحبًا ${name}،` : "مرحبًا،"),
    tagline: "اعرف ما يحتاجه حيوانك الأليف اليوم",
    signOff: "فريق PETTO",
    footer: "تصلك هذه الرسالة لأن لديك حسابًا في PETTO. لديك سؤال؟ ما عليك إلا الرد على هذه الرسالة.",
    plan: (annual: boolean) => (annual ? "PETTO Plus، سنوي" : "PETTO Plus، شهري"),
    whatPlusAdds: "ما يضيفه Plus",
    benefits: {
      pets: (n: number) => `ما يصل إلى ${petsCount(n, true)}`,
      assistant: (n: number) => `${messagesCount(n)} إلى المساعد يوميًا`,
      documents: (perPet: number, reads: number) =>
        `${documentsCount(perPet)} بيطرية لكل حيوان، ويُقرأ منها ما يصل إلى ${documentsCount(reads, true)} يوميًا`,
      pdf: "السجل الصحي لحيوانك الأليف بصيغة PDF لمشاركته",
    },
    receipt: {
      title: "إيصالك",
      number: "رقم الإيصال",
      date: "التاريخ",
      plan: "الخطة",
      period: "فترة الفوترة",
      amount: "المبلغ",
      payment: "الدفع",
      range: (from: string, to: string) => `من ${from} إلى ${to}`,
      trialAmount: (price: string, date: string) => `0.00 دولار اليوم، ثم ${price} في ${date}`,
      mockPayment: "شراء تجريبي: لم يُدفع أي مبلغ",
      storePayment: "يُخصم عبر حسابك في App Store أو Google Play",
      mockNote: "لا يزال PETTO يختبر عمليات الدفع، لذلك لم يُخصم أي مبلغ. يُظهر هذا الإيصال شكل عملية الشراء الحقيقية.",
    },
    manageHint: "يمكنك إدارة اشتراكك أو إلغاؤه في أي وقت من التطبيق: الحساب ← إدارة الاشتراك.",
    welcome: {
      subject: "مرحبًا بك في PETTO Plus",
      title: "مرحبًا بك في PETTO Plus",
      body: "شكرًا لاختيارك Plus. كل ما يضيفه جاهز الآن في التطبيق، لكل حيوان أليف ترعاه.",
    },
    trialStarted: {
      subject: "بدأت تجربتك المجانية لـ PETTO Plus",
      title: "بدأت تجربتك المجانية",
      body: (until: string, price: string) =>
        `استمتع بكل ما يضيفه Plus مجانًا حتى ${until}. إن أبقيت عليه، فسيكلّف ${price} للسنة بعد ذلك. ألغِه قبل هذا التاريخ ولن يُخصم منك أي مبلغ.`,
    },
    resubscribed: {
      subject: "مرحبًا بعودتك إلى PETTO Plus",
      title: "مرحبًا بعودتك إلى Plus",
      body: "عاد Plus مفعّلًا. حيواناتك الأليفة وخطط رعايتها وتذكيراتها كانت كلها في انتظارك.",
    },
    renewed: {
      subject: "إيصال تجديد PETTO Plus",
      title: "تجدّد Plus",
      body: (annual: boolean) =>
        `تجدّد اشتراكك في Plus ${annual ? "لسنة أخرى" : "لشهر آخر"}. شكرًا لبقائك مع PETTO.`,
    },
    canceled: {
      subject: "أُلغي اشتراكك في PETTO Plus",
      title: "أُلغي اشتراكك",
      body: (until: string) =>
        `أُوقف التجديد التلقائي ولن يُخصم منك أي مبلغ بعد الآن. ستحتفظ بـ Plus حتى ${until}. بعد ذلك تبقى حيواناتك الأليفة وخطط رعايتها وتذكيراتها كلها، ولا يعود إلى الخطة المجانية إلا ما يضيفه Plus.`,
      comeBack: "غيّرت رأيك؟ يمكنك الاشتراك من جديد في أي وقت من الحساب في التطبيق.",
    },
    ended: {
      subject: "انتهى اشتراكك في PETTO Plus",
      title: "انتهى Plus",
      body: "حسابك الآن على الخطة المجانية. كل حيواناتك الأليفة وخطط رعايتها وتذكيراتها ما زالت هنا، وتستمر التذكيرات كما كانت.",
      comeBack: "متى أردت Plus من جديد، فهو على بُعد نقرة واحدة في التطبيق.",
    },
  },
};
