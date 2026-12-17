import { Document, Page, Text, View, StyleSheet, Font, pdf } from '@react-pdf/renderer';
import type { LegacyPayrollData } from '../types';
import { exportFile } from './exportUtils';

Font.register({
  family: 'Arimo',
  fonts: [
    { src: 'https://raw.githubusercontent.com/googlefonts/arimo/main/fonts/ttf/Arimo-Regular.ttf', fontWeight: 400 },
    { src: 'https://raw.githubusercontent.com/googlefonts/arimo/main/fonts/ttf/Arimo-Bold.ttf', fontWeight: 700 },
  ],
});

const styles = StyleSheet.create({
  page: {
    padding: 28,
    fontFamily: 'Arimo',
    fontSize: 9,
    color: '#111827',
    lineHeight: 1.35,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1.5,
    borderBottomColor: '#4f46e5',
    paddingBottom: 8,
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: 700,
    color: '#3730a3',
  },
  subtitle: {
    fontSize: 8,
    color: '#6b7280',
    marginTop: 2,
  },
  dateText: {
    fontSize: 8.5,
    color: '#4b5563',
  },
  infoGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 4,
    padding: 8,
    marginBottom: 10,
  },
  infoCol: {
    width: '48%',
  },
  infoLine: {
    fontSize: 8.5,
    marginBottom: 2,
  },
  bold: {
    fontWeight: 700,
  },
  section: {
    marginBottom: 9,
  },
  sectionHeader: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sectionHeaderText: {
    color: '#ffffff',
    fontWeight: 700,
    fontSize: 9,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e5e7eb',
    borderLeftWidth: 0.5,
    borderRightWidth: 0.5,
    borderLeftColor: '#e5e7eb',
    borderRightColor: '#e5e7eb',
  },
  rowAlt: {
    backgroundColor: '#f9fafb',
  },
  rowTotal: {
    backgroundColor: '#eef2ff',
    fontWeight: 700,
  },
  cellLeft: {
    width: '68%',
  },
  cellRight: {
    width: '32%',
    textAlign: 'right',
  },
  calHeader: {
    flexDirection: 'row',
    backgroundColor: '#059669',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  calHeaderCell: {
    color: '#ffffff',
    fontWeight: 700,
    fontSize: 8,
  },
  calRow: {
    flexDirection: 'row',
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e5e7eb',
    fontSize: 7.5,
  },
  colDate: { width: '22%' },
  colShift: { width: '20%' },
  colStatus: { width: '24%' },
  colHours: { width: '14%' },
  colNote: { width: '20%' },
  signatureRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 22,
    paddingTop: 10,
  },
  signatureBox: {
    alignItems: 'center',
    width: '35%',
  },
  signatureLine: {
    borderTopWidth: 1,
    borderTopColor: '#9ca3af',
    width: '100%',
    marginTop: 24,
    paddingTop: 4,
    textAlign: 'center',
    fontSize: 8.5,
    color: '#374151',
  },
  footer: {
    marginTop: 14,
    fontSize: 7.5,
    color: '#9ca3af',
    textAlign: 'center',
  },
});

const SignatureFooter = () => (
  <View wrap={false}>
    <View style={styles.signatureRow}>
      <View style={styles.signatureBox}>
        <Text style={styles.signatureLine}>İşveren / İK Yetkilisi (Kaşe - İmza)</Text>
      </View>
      <View style={styles.signatureBox}>
        <Text style={styles.signatureLine}>Personel (İmza)</Text>
      </View>
    </View>
    <Text style={styles.footer}>Bu belge Vardiyo Uygulaması tarafından otomatik oluşturulmuştur.</Text>
  </View>
);

const TableBlock = ({
  title,
  headerColor,
  rows,
}: {
  title: string;
  headerColor: string;
  rows: { label: string; value: string; bold?: boolean }[];
}) => (
  <View style={styles.section} wrap={false}>
    <View style={[styles.sectionHeader, { backgroundColor: headerColor }]}>
      <Text style={styles.sectionHeaderText}>{title}</Text>
      <Text style={styles.sectionHeaderText}>Tutar / Değer</Text>
    </View>
    {rows.map((r, i) => (
      <View
        key={i}
        style={[
          styles.row,
          i % 2 === 1 ? styles.rowAlt : {},
          r.bold ? styles.rowTotal : {},
        ]}
      >
        <Text style={[styles.cellLeft, r.bold ? styles.bold : {}]}>{r.label}</Text>
        <Text style={[styles.cellRight, r.bold ? styles.bold : {}]}>{r.value}</Text>
      </View>
    ))}
  </View>
);

export const generateAdvancedPayrollPDF = async (
  payrollData: LegacyPayrollData,
  fileName: string,
  userName: string,
  payrollDate: Date
) => {
  const monthStr = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(payrollDate);
  const todayStr = new Date().toLocaleDateString('tr-TR');

  const finalRows: { label: string; value: string; bold?: boolean }[] = [];
  if (payrollData.netKesintiler.bes > 0) {
    finalRows.push({ label: 'BES Kesintisi', value: `-${payrollData.netKesintiler.bes.toFixed(2)} TL` });
  }
  if (payrollData.netKesintiler.other > 0) {
    finalRows.push({ label: 'Diğer (İcra, Avans vb.)', value: `-${payrollData.netKesintiler.other.toFixed(2)} TL` });
  }
  finalRows.push({ label: 'NET HESABA YATAN', value: `${payrollData.hesabaYatanNet.toFixed(2)} TL`, bold: true });

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>VARDİYO BORDRO DÖKÜMÜ</Text>
            <Text style={styles.subtitle}>Resmi ve Onaylı Belge Çıktısıdır.</Text>
          </View>
          <Text style={styles.dateText}>Tarih: {todayStr}</Text>
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLine}><Text style={styles.bold}>Ad Soyad:</Text> {userName}</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Dönem:</Text> {monthStr}</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Puantaj Günü:</Text> {payrollData.stats.payrollDays} Gün</Text>
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.infoLine}><Text style={styles.bold}>Aylık Brüt Maaş:</Text> {(payrollData.baseGrossInfo.daily * 30).toFixed(2)} TL</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Brüt Günlük Ücret:</Text> {payrollData.baseGrossInfo.daily.toFixed(2)} TL</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Kümülatif Vergi Matrahı:</Text> {(payrollData.cumulativeTaxBase || 0).toFixed(2)} TL</Text>
          </View>
        </View>

        <TableBlock
          title="Aylık Çalışma İstatistikleri"
          headerColor="#4f46e5"
          rows={[
            { label: 'Normal Çalışılan Gün', value: `${payrollData.stats.payrollDays} Gün` },
            { label: 'Fazla Mesai Saati', value: `${payrollData.stats.overtimeHours} Saat` },
            { label: 'Gece Çalışması', value: `${payrollData.calculatedNightHours} Saat` },
            { label: 'Devamsızlık / Geç Kalma', value: `${payrollData.stats.absentDays} Gün / ${payrollData.stats.lateHours} Saat` },
          ]}
        />

        <TableBlock
          title="1. Brüt Hakedişler"
          headerColor="#059669"
          rows={[
            { label: 'Aylık Kök Maaş Hakedişi', value: `+${payrollData.incomes.baseMonth.toFixed(2)} TL` },
            { label: 'Fazla Mesai Ücreti', value: `+${payrollData.incomes.overtime.toFixed(2)} TL` },
            { label: 'Gece Çalışması Primi', value: `+${payrollData.incomes.nightBonus.toFixed(2)} TL` },
            { label: 'Resmi Tatil Mesaisi', value: `+${payrollData.incomes.holidayWork.toFixed(2)} TL` },
            { label: 'Toplam Brüt Hakediş', value: `${payrollData.incomes.totalGrossHakedis.toFixed(2)} TL`, bold: true },
          ]}
        />

        <TableBlock
          title="2. Brüt Kesintiler"
          headerColor="#d97706"
          rows={[
            { label: 'Devamsızlık Kesintisi', value: `-${payrollData.deductionsGross.absent.toFixed(2)} TL` },
            { label: 'Geç Kalma Kesintisi', value: `-${payrollData.deductionsGross.late.toFixed(2)} TL` },
            { label: 'Yeni Brüt Matrah (SGK Öncesi)', value: `${payrollData.newGrossMatrah.toFixed(2)} TL`, bold: true },
          ]}
        />

        <TableBlock
          title="3. Yasal Kesintiler (SGK ve Vergi)"
          headerColor="#dc2626"
          rows={[
            { label: 'SGK İşçi Primi (%14)', value: `-${payrollData.taxes.sgk.toFixed(2)} TL` },
            { label: 'İşsizlik Primi (%1)', value: `-${payrollData.taxes.unemployment.toFixed(2)} TL` },
            { label: `Gelir Vergisi (${payrollData.taxBracketLabel || '%15'})`, value: `-${payrollData.taxes.incomeTax.toFixed(2)} TL` },
            { label: 'Damga Vergisi (Binde 7,59)', value: `-${payrollData.taxes.stampTax.toFixed(2)} TL` },
            { label: 'Vergiler Sonrası Net Maaş', value: `${payrollData.netMaaş.toFixed(2)} TL`, bold: true },
          ]}
        />

        <TableBlock title="4. Kesin Hesap ve Ödenecek Net Tutar" headerColor="#1e293b" rows={finalRows} />

        <SignatureFooter />
      </Page>
    </Document>
  );

  const blob = await pdf(doc).toBlob();
  await exportFile(fileName, blob, 'application/pdf');
};

export const generateAdvancedSeverancePDF = async (
  severanceResult: any,
  fileName: string,
  userName: string,
  hireDate: string,
  terminationDate: string,
  grossWage: number
) => {
  const todayStr = new Date().toLocaleDateString('tr-TR');

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={[styles.headerRow, { borderBottomColor: '#d97706' }]}>
          <View>
            <Text style={[styles.title, { color: '#b45309' }]}>VARDİYO TAZMİNAT DÖKÜMÜ</Text>
            <Text style={styles.subtitle}>Resmi ve Onaylı Belge Çıktısıdır.</Text>
          </View>
          <Text style={styles.dateText}>Tarih: {todayStr}</Text>
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLine}><Text style={styles.bold}>Ad Soyad:</Text> {userName}</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Giriş Tarihi:</Text> {new Date(hireDate).toLocaleDateString('tr-TR')}</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Çıkış Tarihi:</Text> {new Date(terminationDate).toLocaleDateString('tr-TR')}</Text>
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.infoLine}><Text style={styles.bold}>Çalışılan Süre:</Text> {severanceResult.yearsWorked.toFixed(2)} Yıl</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Aylık Brüt Ücret:</Text> {grossWage.toFixed(2)} TL</Text>
          </View>
        </View>

        <TableBlock
          title="1. Kıdem Tazminatı"
          headerColor="#d97706"
          rows={[
            { label: 'Brüt Kıdem Tazminatı', value: `+${severanceResult.severanceGross.toFixed(2)} TL` },
            { label: 'Damga Vergisi Kesintisi', value: `-${severanceResult.severanceStampTax.toFixed(2)} TL` },
            { label: 'Net Kıdem Tazminatı', value: `${severanceResult.severanceNet.toFixed(2)} TL`, bold: true },
          ]}
        />

        <TableBlock
          title={`2. İhbar Tazminatı (${severanceResult.noticeWeeks} Hafta)`}
          headerColor="#dc2626"
          rows={[
            { label: 'Brüt İhbar Tazminatı', value: `+${severanceResult.noticeGross.toFixed(2)} TL` },
            { label: 'Gelir Vergisi Kesintisi', value: `-${severanceResult.noticeIncomeTax.toFixed(2)} TL` },
            { label: 'Damga Vergisi Kesintisi', value: `-${severanceResult.noticeStampTax.toFixed(2)} TL` },
            { label: 'Net İhbar Tazminatı', value: `${severanceResult.noticeNet.toFixed(2)} TL`, bold: true },
          ]}
        />

        <TableBlock
          title="3. Toplam Ödenecek Tutar"
          headerColor="#1e293b"
          rows={[
            { label: 'Toplam NET Tazminat (Hesaba Yatan)', value: `${severanceResult.totalNet.toFixed(2)} TL`, bold: true },
          ]}
        />

        <SignatureFooter />
      </Page>
    </Document>
  );

  const blob = await pdf(doc).toBlob();
  await exportFile(fileName, blob, 'application/pdf');
};

export const generateAdvancedCalendarPDF = async (
  calendarDays: any[],
  workLogs: Record<string, any>,
  getShiftForDate: (date: Date) => any,
  employmentStartDate: Date,
  baseDate: Date,
  userName: string,
  fileName: string,
  workType: string
) => {
  const monthStr = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(baseDate);
  const todayStr = new Date().toLocaleDateString('tr-TR');

  const statusMap: Record<string, string> = {
    normal: 'Normal Mesai',
    overtime: 'Fazla Mesai',
    leave: 'Ücretli İzin/Rapor',
    annual_leave: 'Yıllık İzin',
    holiday_work: 'Resmi Tatil Mesaisi',
    absent: 'Devamsızlık',
    late: 'Geç Kalma',
    partial_leave: 'Saatlik İzin',
  };

  const rows: { date: string; shift: string; status: string; hours: string; note: string }[] = [];
  let totalDays = 0;
  let totalOvertimeHours = 0;
  let totalAbsentDays = 0;

  calendarDays.forEach((item) => {
    if (!item.isCurrentMonth || item.date < employmentStartDate) return;

    const dateObj = item.date;
    const dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
    const log = workLogs[dateStr];
    const shift = getShiftForDate(dateObj);
    let statusStr = shift.isOffDay ? 'Hafta Tatili' : shift.id === -2 ? 'Boş / Çalışılmadı' : 'Normal Mesai';
    let isWorked = !shift.isOffDay && shift.id !== -2;

    if (log && log.status) {
      statusStr = statusMap[log.status] || log.status;
      if (log.status === 'absent') {
        isWorked = false;
        totalAbsentDays++;
      } else if (log.status === 'overtime') {
        totalOvertimeHours += log.hours || 0;
        isWorked = true;
      } else if (['normal', 'leave', 'annual_leave', 'holiday_work'].includes(log.status)) {
        isWorked = true;
      }
    } else if (shift.isOffDay || shift.id === -2) {
      isWorked = false;
    }

    if (isWorked) totalDays++;

    const displayDate = new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      weekday: 'short',
    }).format(dateObj);
    const hours = log?.hours ? `${log.hours} Saat` : shift.isOffDay ? '-' : 'Tam Gün';

    rows.push({
      date: displayDate,
      shift: shift.name,
      status: statusStr,
      hours,
      note: log?.note || '-',
    });
  });

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={[styles.headerRow, { borderBottomColor: '#059669' }]}>
          <View>
            <Text style={[styles.title, { color: '#047857' }]}>VARDİYO ÇALIŞMA TAKVİMİ</Text>
            <Text style={styles.subtitle}>Resmi ve Onaylı Belge Çıktısıdır.</Text>
          </View>
          <Text style={styles.dateText}>Tarih: {todayStr}</Text>
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLine}><Text style={styles.bold}>Ad Soyad:</Text> {userName}</Text>
            <Text style={styles.infoLine}><Text style={styles.bold}>Dönem:</Text> {monthStr}</Text>
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.infoLine}>
              <Text style={styles.bold}>Çalışma Tipi:</Text> {workType === 'yevmiye' ? 'Yevmiye (Günlük)' : 'Aylık Bordro'}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.calHeader}>
            <Text style={[styles.calHeaderCell, styles.colDate]}>Tarih</Text>
            <Text style={[styles.calHeaderCell, styles.colShift]}>Vardiya</Text>
            <Text style={[styles.calHeaderCell, styles.colStatus]}>Durum</Text>
            <Text style={[styles.calHeaderCell, styles.colHours]}>Süre</Text>
            <Text style={[styles.calHeaderCell, styles.colNote]}>Not</Text>
          </View>
          {rows.map((r, idx) => (
            <View key={idx} style={[styles.calRow, idx % 2 === 1 ? styles.rowAlt : {}]}>
              <Text style={styles.colDate}>{r.date}</Text>
              <Text style={styles.colShift}>{r.shift}</Text>
              <Text style={styles.colStatus}>{r.status}</Text>
              <Text style={styles.colHours}>{r.hours}</Text>
              <Text style={styles.colNote}>{r.note}</Text>
            </View>
          ))}
        </View>

        <TableBlock
          title="Dönem Özeti"
          headerColor="#059669"
          rows={[
            { label: 'Toplam Çalışılan Gün', value: `${totalDays} Gün`, bold: true },
            { label: 'Toplam Fazla Mesai', value: `${totalOvertimeHours} Saat` },
            { label: 'Toplam Devamsızlık', value: `${totalAbsentDays} Gün` },
          ]}
        />

        <SignatureFooter />
      </Page>
    </Document>
  );

  const blob = await pdf(doc).toBlob();
  await exportFile(fileName, blob, 'application/pdf');
};
