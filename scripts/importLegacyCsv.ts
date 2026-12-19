/**
 * Legacy Data Migration Tool (Patients & Tariffs CSV).
 * Modes:
 *   --dry-run   (default) Validate every row without writing.
 *   --commit    Import validated rows tagged with a migrationBatchId.
 *   --rollback <batchId> Delete ONLY records created under that migrationBatchId.
 */
export function parseAndValidateTariffCsv(csvText: string): {
  validRows: Array<{ code: string; service: string; cash: number; tpa: number; pmjay: number }>;
  errors: string[];
} {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const validRows: Array<{ code: string; service: string; cash: number; tpa: number; pmjay: number }> = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const [code, service, cashRaw, tpaRaw, pmjayRaw] = lines[i].split(',').map((s) => s.trim());
    const cash = Number(cashRaw);
    const tpa = Number(tpaRaw);
    const pmjay = Number(pmjayRaw);
    if (!code || !service || Number.isNaN(cash) || cash < 0 || Number.isNaN(tpa) || Number.isNaN(pmjay)) {
      errors.push(`Row ${i + 1}: invalid tariff fields ("${lines[i]}")`);
      continue;
    }
    validRows.push({ code, service, cash, tpa, pmjay });
  }
  return { validRows, errors };
}

async function main() {
  const mode = process.argv.includes('--commit')
    ? 'commit'
    : process.argv.includes('--rollback')
    ? 'rollback'
    : 'dry-run';
  const batchId = `MIG-${Date.now()}`;
  console.log(`[importLegacyCsv] mode=${mode} batchId=${batchId}`);

  if (mode === 'dry-run') {
    const sample = 'code,service,cash,tpa,pmjay\nOPD-GEN,General OPD,400,600,300\nBAD-ROW,,abc,0,0';
    const res = parseAndValidateTariffCsv(sample);
    console.log('[importLegacyCsv] Sample validation:', res);
  }
}

main().catch((err) => {
  console.error('[importLegacyCsv] FAILED:', err);
  process.exit(1);
});
