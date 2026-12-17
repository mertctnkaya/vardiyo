export const TURKISH_HOLIDAYS_2026: Record<string, string> = {
  "2026-01-01": "Yılbaşı",
  "2026-03-19": "Ramazan Bayramı Arifesi",
  "2026-03-20": "Ramazan Bayramı 1. Gün",
  "2026-03-21": "Ramazan Bayramı 2. Gün",
  "2026-03-22": "Ramazan Bayramı 3. Gün",
  "2026-04-23": "23 Nisan Ulusal Egemenlik Bayramı",
  "2026-05-01": "1 Mayıs Emek ve Dayanışma Günü",
  "2026-05-19": "19 Mayıs Gençlik ve Spor Bayramı",
  "2026-05-26": "Kurban Bayramı Arifesi",
  "2026-05-27": "Kurban Bayramı 1. Gün",
  "2026-05-28": "Kurban Bayramı 2. Gün",
  "2026-05-29": "Kurban Bayramı 3. Gün",
  "2026-05-30": "Kurban Bayramı 4. Gün",
  "2026-07-15": "15 Temmuz Demokrasi Bayramı",
  "2026-08-30": "30 Ağustos Zafer Bayramı",
  "2026-10-29": "29 Ekim Cumhuriyet Bayramı"
};

export const TURKISH_HOLIDAYS_2027: Record<string, string> = {
  "2027-01-01": "Yılbaşı",
  "2027-03-08": "Ramazan Bayramı Arifesi",
  "2027-03-09": "Ramazan Bayramı 1. Gün",
  "2027-03-10": "Ramazan Bayramı 2. Gün",
  "2027-03-11": "Ramazan Bayramı 3. Gün",
  "2027-04-23": "23 Nisan Ulusal Egemenlik ve Çocuk Bayramı",
  "2027-05-01": "1 Mayıs Emek ve Dayanışma Günü",
  "2027-05-15": "Kurban Bayramı Arifesi",
  "2027-05-16": "Kurban Bayramı 1. Gün",
  "2027-05-17": "Kurban Bayramı 2. Gün",
  "2027-05-18": "Kurban Bayramı 3. Gün",
  "2027-05-19": "Kurban Bayramı 4. Gün / 19 Mayıs Gençlik ve Spor Bayramı",
  "2027-07-15": "15 Temmuz Demokrasi ve Millî Birlik Günü",
  "2027-08-30": "30 Ağustos Zafer Bayramı",
  "2027-10-28": "Cumhuriyet Bayramı Arifesi",
  "2027-10-29": "29 Ekim Cumhuriyet Bayramı"
};

export const TURKISH_HOLIDAYS: Record<string, string> = {
  ...TURKISH_HOLIDAYS_2026,
  ...TURKISH_HOLIDAYS_2027,
};

export const getTurkishHoliday = (dateStr: string): string | undefined => {
  return TURKISH_HOLIDAYS[dateStr];
};

export const isTurkishHoliday = (dateStr: string): boolean => {
  return Boolean(TURKISH_HOLIDAYS[dateStr]);
};
