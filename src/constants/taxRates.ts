/**
 * Türkiye Vergi ve SGK Mevzuatı Sabitleri (2026 Yılı — GVK 103, 23/18, 5510 m.82, 4857)
 */

export interface TaxBracket {
  limit: number; // Kümülatif üst sınır (TL). Son dilim için Infinity.
  rate: number;  // Gelir vergisi oranı (örn: 0.15)
}

/**
 * 2026 Gelir Vergisi Dilimleri (Ücret Gelirleri İçin GVK 103)
 * 1. Dilim: 190.000 TL'ye kadar %15
 * 2. Dilim: 400.000 TL'nin 190.000 TL'si için 28.500 TL, fazlası %20
 * 3. Dilim: 1.500.000 TL'nin 400.000 TL'si için 70.500 TL, fazlası %27 (Ücretliler için)
 * 4. Dilim: 5.300.000 TL'nin 1.500.000 TL'si için 367.500 TL, fazlası %35
 * 5. Dilim: 5.300.000 TL'den fazlasının 5.300.000 TL'si için 1.697.500 TL, fazlası %40
 */
export const TAX_BRACKETS: TaxBracket[] = [
  { limit: 190000, rate: 0.15 },
  { limit: 400000, rate: 0.20 },
  { limit: 1500000, rate: 0.27 },
  { limit: 5300000, rate: 0.35 },
  { limit: Infinity, rate: 0.40 }
];

/**
 * 2026 Asgari Ücret Vergi İstisnaları (GVK Madde 23/18):
 * 2026 Brüt Asgari Ücret: 33.030,00 TL (Günlük: 1.101,00 TL)
 * Aylık SGK Primi (%14): 4.624,20 TL
 * Aylık İşsizlik Fonu (%1): 330,30 TL
 * Aylık Vergi Matrahı: 28.075,50 TL
 * Damga Vergisi İstisnası: 250,70 TL (33.030,00 * 0.00759)
 *
 * Asgari ücretlinin kümülatif matrahı 7. ayda (Temmuz: 196.528,50 TL) 190.000 TL sınırını aşarak %20 dilimine girer.
 */
export const MONTHLY_MIN_WAGE_GV_EXEMPTIONS: Record<number, number> = {
  0: 4211.33, // Ocak (0-indeksli)
  1: 4211.33, // Şubat
  2: 4211.33, // Mart
  3: 4211.33, // Nisan
  4: 4211.33, // Mayıs
  5: 4211.33, // Haziran
  6: 4537.75, // Temmuz (190.000 TL dilim geçişi)
  7: 5615.10, // Ağustos (%20 tam dilim)
  8: 5615.10, // Eylül
  9: 5615.10, // Ekim
  10: 5615.10, // Kasım
  11: 5615.10  // Aralık
};

export const TAX_CONSTANTS = {
  YEAR: 2026,
  GROSS_MIN_WAGE: 33030.00,
  DAILY_GROSS_MIN_WAGE: 1101.00,
  NET_MIN_WAGE: 28075.50,
  STAMP_TAX_RATE: 0.00759,
  INCOME_TAX_TIER_1: 0.15,
  TAX_RATE_TIER_1: 0.15,
  SGK_RATE: 0.14,
  UNEMPLOYMENT_RATE: 0.01,
  SGK_CEILING_MULTIPLIER: 9, // 7566 sayılı Kanun / 5510 m.82 (01.01.2026 itibarıyla 9 kat)
  SGK_MONTHLY_CEILING: 297270.00, // 33.030 * 9
  SGK_DAILY_CEILING: 9909.00,     // 1.101 * 9
  MIN_WAGE_GV_EXEMPTION: 4211.33, // 1. dilim istisnası
  MIN_WAGE_DV_EXEMPTION: 250.70,  // Damga vergisi istisnası (33.030 * 0.00759)
  MIN_WAGE_TOTAL_TAX_EXEMPTION: 4462.03,
  HOURLY_CALC_NET_LIMIT: 4462.03,
  HOURLY_CALC_COEF_1: 0.71491,    // 1 - 0.15 - 0.85*0.15 - 0.00759
  HOURLY_CALC_COEF_2: 0.85,       // 1 - 0.14 - 0.01 (Asgari ücret ve altı net/brüt oranı)
  SEVERANCE_CEILING_H1_2026: 64948.77, // 01.01.2026 - 30.06.2026
  SEVERANCE_CEILING_H2_2026: 73729.87, // 01.07.2026 - 31.12.2026
  SEVERANCE_CEILING: 73729.87
};

/**
 * İşten ayrılış tarihine göre geçerli Kıdem Tazminatı Tavanını döndürür.
 */
export const getSeveranceCeiling = (terminationDateStr?: string): number => {
  if (terminationDateStr && terminationDateStr >= '2026-01-01' && terminationDateStr <= '2026-06-30') {
    return TAX_CONSTANTS.SEVERANCE_CEILING_H1_2026;
  }
  return TAX_CONSTANTS.SEVERANCE_CEILING_H2_2026;
};
