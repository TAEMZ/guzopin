const ETHIOPIAN_EPOCH_JDN = 1724221; // 1 Meskerem 1
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // Africa/Addis_Ababa (UTC+3)

const ETHIOPIAN_MONTHS: Array<{ en: string; am: string }> = [
  { en: "Meskerem", am: "መስከረም" },
  { en: "Tikimt", am: "ጥቅምት" },
  { en: "Hidar", am: "ኅዳር" },
  { en: "Tahsas", am: "ታኅሣሥ" },
  { en: "Tir", am: "ጥር" },
  { en: "Yekatit", am: "የካቲት" },
  { en: "Megabit", am: "መጋቢት" },
  { en: "Miazia", am: "ሚያዝያ" },
  { en: "Ginbot", am: "ግንቦት" },
  { en: "Sene", am: "ሰኔ" },
  { en: "Hamle", am: "ሐምሌ" },
  { en: "Nehase", am: "ነሐሴ" },
  { en: "Pagumen", am: "ጳጉሜን" },
];

export interface EthiopianDateTime {
  year: number;
  month: number;
  day: number;
  monthNameEn: string;
  monthNameAm: string;
  ethHour: number;
  minute: number;
  periodAm: "ጠዋት" | "ቀን" | "ማታ" | "ሌሊት";
  periodEn: "Morning" | "Day" | "Evening" | "Night";
  formattedEn: string;
  formattedAm: string;
  timeEn: string;
  timeAm: string;
}

function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function isEthiopianLeapYear(ethYear: number): boolean {
  return ((ethYear % 4) + 4) % 4 === 3;
}

function getEatPeriod(eatHour: number): {
  periodAm: EthiopianDateTime["periodAm"];
  periodEn: EthiopianDateTime["periodEn"];
} {
  if (eatHour >= 6 && eatHour < 12) {
    return { periodAm: "ጠዋት", periodEn: "Morning" };
  }
  if (eatHour >= 12 && eatHour < 18) {
    return { periodAm: "ቀን", periodEn: "Day" };
  }
  if (eatHour >= 18 && eatHour < 22) {
    return { periodAm: "ማታ", periodEn: "Evening" };
  }
  return { periodAm: "ሌሊት", periodEn: "Night" };
}

export function toEthiopianDateTime(input: Date | string): EthiopianDateTime {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid date input");
  }

  // Explicitly normalize to Africa/Addis_Ababa (UTC+3) regardless of server TZ
  const eat = new Date(date.getTime() + EAT_OFFSET_MS);
  const gYear = eat.getUTCFullYear();
  const gMonth = eat.getUTCMonth() + 1;
  const gDay = eat.getUTCDate();
  const eatHour = eat.getUTCHours();
  const minute = eat.getUTCMinutes();

  const jdn = gregorianToJdn(gYear, gMonth, gDay);
  const diff = jdn - ETHIOPIAN_EPOCH_JDN;
  const cycle = Math.floor(diff / 1461);
  const r = ((diff % 1461) + 1461) % 1461;

  // Year 3 of each 4-year cycle (ethYear % 4 === 3) has 366 days (Pagumen 6)
  let yearOffset: number;
  let dayOfYear: number;
  if (r < 365) {
    yearOffset = 0;
    dayOfYear = r;
  } else if (r < 730) {
    yearOffset = 1;
    dayOfYear = r - 365;
  } else if (r < 1096) {
    yearOffset = 2;
    dayOfYear = r - 730;
  } else {
    yearOffset = 3;
    dayOfYear = r - 1096;
  }

  const year = cycle * 4 + yearOffset + 1;
  const month = Math.floor(dayOfYear / 30) + 1;
  const day = (dayOfYear % 30) + 1;

  const monthNames = ETHIOPIAN_MONTHS[month - 1] ?? ETHIOPIAN_MONTHS[0];
  const rawEthHour = (((eatHour - 6) % 12) + 12) % 12;
  const ethHour = rawEthHour === 0 ? 12 : rawEthHour;
  const { periodAm, periodEn } = getEatPeriod(eatHour);
  const paddedMin = String(minute).padStart(2, "0");

  return {
    year,
    month,
    day,
    monthNameEn: monthNames.en,
    monthNameAm: monthNames.am,
    ethHour,
    minute,
    periodAm,
    periodEn,
    formattedEn: `${monthNames.en} ${day}, ${year}`,
    formattedAm: `${monthNames.am} ${day} ቀን ${year} ዓ.ም.`,
    timeEn: `${ethHour}:${paddedMin} ${periodEn}`,
    timeAm: `${ethHour}:${paddedMin} ${periodAm}`,
  };
}
