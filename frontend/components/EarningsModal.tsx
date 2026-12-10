import React, { useState } from 'react';
import { X, Printer, Briefcase, Calendar, ShieldAlert, Receipt, Plus, Moon, Palmtree, Banknote } from 'lucide-react';

export default function EarningsModal({
  earningsModalEmp,
  setEarningsModalEmp,
  selectedEmployer,
  getEmployeeEarningsData,
  computeEarningsSummary,
  updateEmployeeEarningsConfig,
  handleDeleteWeek,
  handleAddWeek,
  newWeek,
  setNewWeek,
  handleDeleteFine,
  handleAddFine,
  newFine,
  setNewFine,
  handlePrintPayroll
}: any) {
  if (!earningsModalEmp) return null;

  const emp = earningsModalEmp;
  const eData = getEmployeeEarningsData(emp.id) || {};
  const summary = computeEarningsSummary(emp.id) || {
    calculatedWeeks: [],
    totalFahrtpreis: 0,
    totalAktion: 0,
    totalServiceFee: 0,
    gesamtBruttoTrips: 0,
    totalDriverCommission: 0,
    totalTips: 0,
    totalGrossDriverEarnings: 0,
    totalFines: 0,
    totalDeductions: 0,
    totalNetEarnings: 0,
    bankTransferAmount: 0,
    cashPaid: 0,
    monthlyContractBasePay: 0,
    baseAmount: 0,
    healthInsuranceAmount: 0,
    advancesAmount: 0,
    internalDeductions: 0,
    vacationAmount: 0,
    nightBonusAmount: 0,
    liquidoCalculado: 0,
    liquidoConPropina: 0,
    netAfterHealthInsurance: 0,
    finalTransferAmount: 0
  };

  const payrollLimit = Number(eData.minijobLimit ?? (emp.contractType === 'Minijob' ? 603 : 0));
  const nightBonusEnabled = Boolean(eData.includeNightBonusInPayroll);
  const nightBonusValue = Number(eData.nightBonusAmount || 0);
  const healthInsuranceValue = Number(eData.healthInsuranceAmount ?? summary.healthInsuranceAmount ?? 0);
  const advancesValue = Number(eData.advancesAmount ?? summary.advancesAmount ?? 0);
  const totalFinesValue = Number(summary.totalFines || 0);
  const internalDeductionsValue = Number(summary.internalDeductions ?? (advancesValue + totalFinesValue));
  const vacationCode = eData.vacationCode || 'URL-01';
  const vacationAmount = Number(eData.vacationAmount ?? eData.vacationProvision ?? summary.vacationAmount ?? 0);
  const tipsValue = Number(summary.totalTips || 0);
  const baseValue = Number(summary.baseAmount ?? summary.totalDriverCommission ?? 0);
  const includedNightBonus = nightBonusEnabled ? nightBonusValue : 0;

  const liquidoCalculado = Number(
    summary.liquidoCalculado ??
    Math.max(0, baseValue + includedNightBonus - vacationAmount - internalDeductionsValue)
  );
  const liquidoConPropina = Number(summary.liquidoConPropina ?? (liquidoCalculado + tipsValue));
  const cappedPayrollTransfer = Number(
    summary.bankTransferAmount ??
    (payrollLimit > 0 ? Math.min(liquidoConPropina, payrollLimit) : liquidoConPropina)
  );
  const finalCashInHand = Number(
    summary.cashPaid ?? Math.max(0, liquidoConPropina - cappedPayrollTransfer - tipsValue)
  );
  const netAfterHealthInsurance = Number(
    summary.netAfterHealthInsurance ?? Math.max(0, cappedPayrollTransfer - healthInsuranceValue)
  );
  const finalTransferToDriver = Number(
    summary.finalTransferAmount ?? (netAfterHealthInsurance + tipsValue)
  );

  const [payrollExtractText, setPayrollExtractText] = useState('');
  const [extractStatus, setExtractStatus] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState(false);

  const formatShortDate = (isoDate: string) => {
    if (!isoDate) return '';
    const [, m, d] = isoDate.split('-');
    return d && m ? `${d}.${m}` : '';
  };

  const getIsoWeekLabel = (isoDate: string) => {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `KW ${String(weekNo).padStart(2, '0')}`;
  };

  const handleStartDateChange = (startIso: string) => {
    let endIso = newWeek.endDate || '';
    if (startIso) {
      const [y, m, d] = startIso.split('-').map(Number);
      const endObj = new Date(Date.UTC(y, m - 1, d + 6));
      endIso = endObj.toISOString().substring(0, 10);
    }
    const formattedRange = startIso && endIso
      ? `${formatShortDate(startIso)} - ${formatShortDate(endIso)}`
      : '';
    const autoKw = startIso ? getIsoWeekLabel(startIso) : '';

    setNewWeek((prev: any) => {
      const currentKw = (prev.kw || '').trim();
      const canAutofillKw = !currentKw || prev.kwAutoFilled === true;

      return {
        ...prev,
        kw: canAutofillKw && autoKw ? autoKw : prev.kw,
        kwAutoFilled: canAutofillKw && Boolean(autoKw),
        startDate: startIso,
        endDate: endIso,
        dateRange: formattedRange
      };
    });
  };

  const handleEndDateChange = (endIso: string) => {
    const startIso = newWeek.startDate || '';
    const formattedRange = startIso && endIso
      ? `${formatShortDate(startIso)} - ${formatShortDate(endIso)}`
      : '';

    setNewWeek((prev: any) => ({
      ...prev,
      endDate: endIso,
      dateRange: formattedRange
    }));
  };

  const handleExtractPayrollData = async () => {
    if (!payrollExtractText.trim()) return;
    setIsExtracting(true);
    setExtractStatus('');
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://software-uber.onrender.com';
      const res = await fetch(`${apiUrl}/api/employees/${emp.id}/extract-payroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: payrollExtractText })
      });
      const data = await res.json();
      if (res.ok && data.employee) {
        setEarningsModalEmp((prev: any) => ({ ...prev, ...data.employee }));
        setExtractStatus('Datos fiscales y de SS extraídos y guardados en BD.');
        setPayrollExtractText('');
      } else {
        setExtractStatus(data.error || 'No se pudieron extraer los datos.');
      }
    } catch (err) {
      setExtractStatus('Error de conexión al extraer datos.');
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 print:static print:block print:bg-white print:p-0 print:m-0">
      <div className="bg-white text-black w-full max-w-5xl p-4 sm:p-8 border border-gray-400 shadow-2xl relative max-h-[95vh] overflow-y-auto print:max-h-none print:h-auto print:overflow-visible print:shadow-none print:border-0 print:p-0 print:m-0 print:w-full print:max-w-none">

        <button
          onClick={() => setEarningsModalEmp(null)}
          className="absolute top-6 right-6 text-gray-400 hover:text-black print:hidden"
        >
          <X className="w-6 h-6" />
        </button>

        <div id="payroll-document" className="space-y-4 bg-white text-black print:space-y-1.5 print:text-[9px] print:leading-tight">

          <div className="border-b border-gray-300 pb-3 mb-4 print:pb-1 print:mb-1.5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-2 print:hidden">
              <div className="flex items-center gap-2">
                <span className="bg-black text-white px-2.5 py-1 font-extrabold text-sm tracking-tight">Uber Staff</span>
                <span className="text-xs font-mono uppercase bg-emerald-100 text-emerald-900 px-2 py-0.5 font-bold border border-emerald-300">
                  Nómina & Ganancias Semanales
                </span>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <button
                  onClick={handlePrintPayroll}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-black text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border border-gray-300 transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2 bg-gray-50 p-3 border border-gray-200 print:grid-cols-2 print:gap-3 print:mt-0 print:p-1.5 print:bg-white print:border print:border-gray-300">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-black print:text-sm">{emp.lastName}, {emp.firstName}</h2>
                <p className="text-[11px] text-gray-600 font-mono mt-0.5 print:text-[8.5px]">
                  <strong>ID:</strong> {emp.id} | <strong>Dirección:</strong> {emp.address || '-'}, {emp.zipCode || ''} {emp.city || ''}
                </p>
                <p className="text-[11px] text-gray-600 font-mono print:text-[8.5px]">
                  <strong>Id. fiscal (extraído):</strong> {emp.stNummer || 'Pendiente de extracción'} | <strong>Seg. social (extraído):</strong> {emp.svNummer || 'Pendiente de extracción'}
                </p>
              </div>

              <div className="flex flex-col justify-end text-left md:text-right border-t md:border-t-0 border-gray-200 pt-1 md:pt-0 print:border-0 print:pt-0">
                <p className="text-[11px] font-semibold text-gray-800 print:text-[8.5px]">
                  Empleador: <span className="font-extrabold text-black">{selectedEmployer?.name}</span>
                </p>
                <p className="text-[10px] text-gray-500 print:text-[8px]">{selectedEmployer?.address}</p>
                <p className="text-[11px] font-mono text-emerald-800 font-bold mt-0.5 print:text-[8.5px]">
                  Seguro médico (extraído): {emp.krankenkasse || '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="mb-4 bg-emerald-50/40 border border-emerald-200 p-3 print:hidden">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-950">
                Extracción Automática de Datos Fiscales / SS (Sin Ingreso Manual)
              </span>
              {extractStatus && (
                <span className="text-[11px] font-mono font-bold text-emerald-800">{extractStatus}</span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={payrollExtractText}
                onChange={(e) => setPayrollExtractText(e.target.value)}
                placeholder="Pega aquí el texto de la nómina Lexware (ej. Pers.-Nr., SV-Nummer, Steuer ID Nr., Kasse, IBAN)..."
                className="flex-1 bg-white border border-gray-300 p-2 text-xs font-mono focus:outline-none focus:border-black"
              />
              <button
                type="button"
                onClick={handleExtractPayrollData}
                disabled={isExtracting}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider shrink-0"
              >
                {isExtracting ? 'Extrayendo...' : 'Extraer y Guardar'}
              </button>
            </div>
          </div>

          <div className="mb-4 bg-white border border-gray-300 p-3 print:mb-1.5 print:p-1.5 print:border-gray-300">
            <div className="flex items-center justify-between mb-2 print:mb-1">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-black flex items-center gap-2 print:text-[9px]">
                <Briefcase className="w-3.5 h-3.5 text-emerald-600" />
                Parámetros del Contrato y Límites de Nómina
              </h3>
              <span className="text-[10px] text-gray-500 font-mono print:text-[8px]">Guardado en DB</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs print:grid-cols-5 print:gap-1.5 print:text-[8.5px]">
              <div>
                <span className="block text-gray-600 font-bold mb-0.5">Tipo Contrato (Fijo)</span>
                <div className="w-full bg-gray-100 p-1.5 border border-gray-300 font-bold text-black flex items-center print:p-1">
                  {(eData.contractType || emp.contractType) === 'Teilzeit' ? 'Teilzeit (1/2 Tiempo)' : 'Minijob'}
                </div>
              </div>

              <div>
                <span className="block text-gray-600 font-bold mb-0.5">% Parte Conductor (Fijo)</span>
                <div className="w-full bg-gray-100 p-1.5 border border-gray-300 font-mono font-bold text-black flex items-center justify-between print:p-1">
                  <span>{eData.commissionRate ?? 40}</span>
                  <span className="text-gray-500">%</span>
                </div>
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-0.5">Horas Contrato (h/sem)</label>
                <input
                  type="number"
                  value={eData.contractHours ?? ''}
                  onChange={(e) => updateEmployeeEarningsConfig(emp.id, { contractHours: Number(e.target.value) })}
                  className="w-full bg-gray-50 p-1.5 border border-gray-300 font-mono font-bold focus:outline-none focus:border-black print:p-1"
                />
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-0.5">Tarifa Horaria (€/h)</label>
                <input
                  type="number"
                  step="0.01"
                  value={eData.hourlyRate ?? ''}
                  onChange={(e) => updateEmployeeEarningsConfig(emp.id, { hourlyRate: Number(e.target.value) })}
                  className="w-full bg-gray-50 p-1.5 border border-gray-300 font-mono font-bold focus:outline-none focus:border-black print:p-1"
                />
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-0.5">Tope Nómina / Minijob (€)</label>
                <input
                  type="number"
                  step="0.01"
                  value={payrollLimit}
                  onChange={(e) => updateEmployeeEarningsConfig(emp.id, { minijobLimit: Number(e.target.value) })}
                  className="w-full bg-gray-50 p-1.5 border border-gray-300 font-mono font-bold focus:outline-none focus:border-black print:p-1"
                />
              </div>
            </div>

            {payrollLimit > 0 && (
              <div className="mt-2 p-2 bg-amber-50 border-l-4 border-amber-500 text-[11px] font-mono text-amber-950 print:hidden">
                Límite en nómina/transferencia configurado en <strong>€{payrollLimit.toFixed(2)}</strong>. El excedente (restando tope y propina) pasa automáticamente a <strong>En mano / Metálico</strong>.
              </div>
            )}
          </div>

          <div className="mb-4 bg-white border border-gray-300 p-3 print:mb-1.5 print:p-1.5 print:border-gray-300">
            <div className="flex justify-between items-center mb-2 print:mb-1">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-black flex items-center gap-2 print:text-[9px]">
                <Calendar className="w-3.5 h-3.5 text-black" />
                Detalle de Semanas de Trabajo (Kalenderwoche - KW)
              </h3>
              <span className="text-[11px] font-mono font-semibold text-emerald-800 print:text-[8px]">
                Semanas registradas: {summary.calculatedWeeks.length}
              </span>
            </div>

            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-center text-[11px] font-mono border-collapse border border-gray-300 print:text-[8px]">
                <thead className="bg-black text-white uppercase text-[10px] tracking-wider print:text-[7.5px]">
                  <tr>
                    <th className="p-1.5 border border-gray-800">KW</th>
                    <th className="p-1.5 border border-gray-800">Fechas</th>
                    <th className="p-1.5 border border-gray-800">Fahrtpreis (€)</th>
                    <th className="p-1.5 border border-gray-800">Aktion (€)</th>
                    <th className="p-1.5 border border-gray-800">Comisión Serv. (€)</th>
                    <th className="p-1.5 border border-gray-800 bg-gray-800">Total Net Viajes (€)</th>
                    <th className="p-1.5 border border-gray-800 bg-emerald-900">{eData.commissionRate ?? 40}% Conductor (€)</th>
                    <th className="p-1.5 border border-gray-800">Propina (€)</th>
                    <th className="p-1.5 border border-gray-800 bg-emerald-950">Total Semanal (€)</th>
                    <th className="p-1.5 border border-gray-800 print:hidden">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {summary.calculatedWeeks.map((w: any) => (
                    <tr key={w.id} className="hover:bg-gray-50">
                      <td className="p-1.5 border border-gray-200 font-bold text-black">{w.kw}</td>
                      <td className="p-1.5 border border-gray-200 text-gray-600">{w.dateRange}</td>
                      <td className="p-1.5 border border-gray-200">€{Number(w.fahrtpreis).toFixed(2)}</td>
                      <td className="p-1.5 border border-gray-200 text-emerald-700">€{Number(w.aktion).toFixed(2)}</td>
                      <td className="p-1.5 border border-gray-200 text-emerald-700">€{Number(w.serviceFee).toFixed(2)}</td>
                      <td className="p-1.5 border border-gray-200 font-bold bg-gray-50">€{Number(w.tripNetTotal).toFixed(2)}</td>
                      <td className="p-1.5 border border-gray-200 font-bold text-emerald-800 bg-emerald-50/50">
                        €{Number(w.driverShare).toFixed(2)}
                      </td>
                      <td className="p-1.5 border border-gray-200">€{Number(w.tip).toFixed(2)}</td>
                      <td className="p-1.5 border border-gray-200 font-extrabold text-black bg-gray-100">
                        €{Number(w.weekTotal).toFixed(2)}
                      </td>
                      <td className="p-1.5 border border-gray-200 text-center print:hidden">
                        <button
                          onClick={() => handleDeleteWeek(emp.id, w.id)}
                          className="text-gray-400 hover:text-red-600 transition-colors p-1"
                          title="Eliminar semana"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>

                <tfoot className="bg-gray-100 font-extrabold text-black">
                  <tr>
                    <td colSpan={2} className="p-1.5 border border-gray-300 text-right uppercase text-[10px] print:text-[7.5px]">Totales Mes:</td>
                    <td className="p-1.5 border border-gray-300">€{summary.totalFahrtpreis.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300 text-emerald-800">€{summary.totalAktion.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300 text-emerald-800">€{summary.totalServiceFee.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300 bg-gray-200">€{summary.gesamtBruttoTrips.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300 bg-emerald-100 text-emerald-900">€{summary.totalDriverCommission.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300">€{summary.totalTips.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300 bg-black text-white">€{summary.totalGrossDriverEarnings.toFixed(2)}</td>
                    <td className="p-1.5 border border-gray-300 print:hidden"></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <form onSubmit={(e) => handleAddWeek(emp.id, e)} className="mt-3 pt-2 border-t border-gray-200 bg-gray-50 p-2.5 print:hidden">
              <div className="text-[11px] font-bold text-gray-700 uppercase mb-1.5">Agregar Nueva Semana (KW) a la Base de Datos</div>
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs font-mono">
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">KW</label>
                  <input
                    type="text"
                    placeholder="KW 40"
                    value={newWeek.kw}
                    onChange={(e) => setNewWeek((prev: any) => ({ ...prev, kw: e.target.value, kwAutoFilled: false }))}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">Desde</label>
                  <input
                    type="date"
                    value={newWeek.startDate || ''}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">Hasta</label>
                  <input
                    type="date"
                    value={newWeek.endDate || ''}
                    onChange={(e) => handleEndDateChange(e.target.value)}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">Fahrtpreis €</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newWeek.fahrtpreis}
                    onChange={(e) => setNewWeek((prev: any) => ({ ...prev, fahrtpreis: e.target.value }))}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">Aktion €</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newWeek.aktion}
                    onChange={(e) => setNewWeek((prev: any) => ({ ...prev, aktion: e.target.value }))}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">Servicio €</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newWeek.serviceFee}
                    onChange={(e) => setNewWeek((prev: any) => ({ ...prev, serviceFee: e.target.value }))}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-gray-500 uppercase mb-0.5">Propina €</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newWeek.tip}
                    onChange={(e) => setNewWeek((prev: any) => ({ ...prev, tip: e.target.value }))}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="mt-2 w-full bg-black hover:bg-gray-800 text-white text-xs font-bold py-1.5 uppercase tracking-wider flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Guardar Semana en BD</span>
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 print:block print:mb-1.5">
            <div className="bg-white border border-gray-300 p-3 print:hidden">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-black flex items-center justify-between mb-2">
                <span className="flex items-center gap-2">
                  <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                  Multas Internas (No visibles como multa en nómina)
                </span>
                <span className="text-[10px] font-mono bg-red-100 text-red-800 px-1.5 py-0.5 print:hidden">Uso Interno</span>
              </h3>

              <div className="print:hidden">
                {(eData.fines || []).length === 0 ? (
                  <p className="text-xs text-gray-400 italic py-1">Sin multas internas registradas en la BD.</p>
                ) : (
                  <div className="space-y-1.5 mb-3 font-mono text-xs">
                    {(eData.fines || []).map((f: any) => (
                      <div key={f.id} className="flex items-center justify-between bg-red-50/60 p-1.5 border border-red-200 text-red-900">
                        <div>
                          <div className="font-bold">{f.description}</div>
                          <div className="text-[10px] text-red-700">AZ: {f.aktenzeichen || '-'} | PIN: {f.pin || '-'}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-red-700">-€{Number(f.amount).toFixed(2)}</span>
                          <button onClick={() => handleDeleteFine(emp.id, f.id)} className="text-red-400 hover:text-red-800">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={(e) => handleAddFine(emp.id, e)} className="bg-gray-50 p-2.5 border border-gray-200 text-xs space-y-1.5">
                  <div className="font-bold text-gray-700 text-[10px] uppercase">Registrar Multa Interna en BD</div>
                  <input
                    type="text"
                    placeholder="Descripción de infracción (uso interno)"
                    value={newFine.description}
                    onChange={(e) => setNewFine((prev: any) => ({ ...prev, description: e.target.value }))}
                    className="w-full p-1 bg-white border border-gray-300 text-xs"
                    required
                  />
                  <div className="grid grid-cols-3 gap-1.5 font-mono">
                    <input
                      type="text"
                      placeholder="Aktenzeichen"
                      value={newFine.aktenzeichen}
                      onChange={(e) => setNewFine((prev: any) => ({ ...prev, aktenzeichen: e.target.value }))}
                      className="p-1 bg-white border border-gray-300 text-[11px]"
                    />
                    <input
                      type="text"
                      placeholder="PIN"
                      value={newFine.pin}
                      onChange={(e) => setNewFine((prev: any) => ({ ...prev, pin: e.target.value }))}
                      className="p-1 bg-white border border-gray-300 text-[11px]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Monto €"
                      value={newFine.amount}
                      onChange={(e) => setNewFine((prev: any) => ({ ...prev, amount: e.target.value }))}
                      className="p-1 bg-white border border-gray-300 text-[11px]"
                      required
                    />
                  </div>
                  <button type="submit" className="w-full bg-red-800 hover:bg-red-900 text-white py-1 font-bold uppercase text-[10px]">
                    Guardar Multa Interna en BD
                  </button>
                </form>
              </div>
            </div>

            <div className="bg-white border border-gray-300 p-3 flex flex-col justify-between print:border-0 print:p-0">
              <div className="space-y-2.5 text-xs print:hidden">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-black flex items-center gap-2">
                  <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                  Vacaciones, Suplemento Nocturno y Adelantos
                </h3>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-gray-600 font-bold mb-0.5 flex items-center gap-1">
                      <Palmtree className="w-3 h-3 text-emerald-700" />
                      <span>Código Vacaciones</span>
                    </label>
                    <input
                      type="text"
                      value={vacationCode}
                      onChange={(e) => updateEmployeeEarningsConfig(emp.id, { vacationCode: e.target.value })}
                      className="w-full bg-gray-100 p-1.5 border border-gray-300 font-mono font-bold text-black print:bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 font-bold mb-0.5">Importe Vacaciones (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={vacationAmount}
                      onChange={(e) => updateEmployeeEarningsConfig(emp.id, { vacationAmount: Number(e.target.value), vacationProvision: Number(e.target.value) })}
                      className="w-full bg-gray-100 p-1.5 border border-gray-300 font-mono font-bold text-black print:bg-transparent"
                    />
                  </div>
                </div>

                <div className="bg-gray-50 p-2 border border-gray-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-gray-700 font-bold flex items-center gap-1">
                      <Moon className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Suplemento Nocturno (€ manual)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold cursor-pointer print:hidden">
                      <input
                        type="checkbox"
                        checked={nightBonusEnabled}
                        onChange={(e) => updateEmployeeEarningsConfig(emp.id, { includeNightBonusInPayroll: e.target.checked })}
                        className="accent-black"
                      />
                      <span>Reflejar en nómina</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    value={nightBonusValue}
                    onChange={(e) => updateEmployeeEarningsConfig(emp.id, { nightBonusAmount: Number(e.target.value) })}
                    className="w-full bg-white p-1.5 border border-gray-300 font-mono font-bold text-black print:bg-transparent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-600 font-bold mb-0.5">Seguro Médico (€ a descontar)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={healthInsuranceValue}
                      onChange={(e) => updateEmployeeEarningsConfig(emp.id, { healthInsuranceAmount: Number(e.target.value) })}
                      className="w-full bg-gray-100 p-1.5 border border-gray-300 font-mono font-bold text-black print:bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="text-gray-600 font-bold mb-0.5 flex items-center gap-1">
                      <Banknote className="w-3.5 h-3.5 text-amber-700" />
                      <span>Adelanto (Siguiente Nómina €)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={advancesValue}
                      onChange={(e) => updateEmployeeEarningsConfig(emp.id, { advancesAmount: Number(e.target.value) })}
                      className="w-full bg-gray-100 p-1.5 border border-gray-300 font-mono font-bold text-black print:bg-transparent"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-3 p-2.5 bg-gray-900 text-white font-mono text-xs space-y-1 print:mt-0 print:p-1.5 print:text-[8.5px] print:break-inside-avoid print:bg-gray-900 print:text-white print:[-webkit-print-color-adjust:exact]">
                <div className="flex justify-between">
                  <span className="text-gray-400">Base:</span>
                  <span>€{baseValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-red-400">
                  <span>Vacaciones ({vacationCode}):</span>
                  <span>-€{vacationAmount.toFixed(2)}</span>
                </div>
                {nightBonusEnabled && (
                  <div className="flex justify-between text-indigo-300">
                    <span>Suplemento Nocturno:</span>
                    <span>+€{includedNightBonus.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-red-400">
                  <span>Adelantos / Cálculo Interno:</span>
                  <span>-€{internalDeductionsValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-xs border-t border-gray-700 pt-1 text-emerald-400 print:text-[9px]">
                  <span>LÍQUIDO CALCULADO:</span>
                  <span>€{liquidoCalculado.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>Propina:</span>
                  <span>+€{tipsValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-white border-t border-gray-800 pt-1">
                  <span>A Nómina (Tope):</span>
                  <span>€{cappedPayrollTransfer.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-amber-300">
                  <span>Pagado en Mano / Metálico:</span>
                  <span>€{finalCashInHand.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-red-400 border-t border-gray-800 pt-1">
                  <span>Seguro Médico:</span>
                  <span>-€{healthInsuranceValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-gray-300">
                  <span>Neto tras Seguro Médico:</span>
                  <span>€{netAfterHealthInsurance.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>+ Propina:</span>
                  <span>+€{tipsValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-xs border-t border-gray-700 pt-1 text-emerald-400 print:text-[9px]">
                  <span>FINAL A TRANSFERIR:</span>
                  <span>€{finalTransferToDriver.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-black text-white p-4 border border-black flex flex-col md:flex-row justify-between items-center gap-4 print:flex-row print:p-2 print:gap-2 print:break-inside-avoid print:bg-black print:text-white print:[-webkit-print-color-adjust:exact]">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 block mb-0.5 print:text-[7.5px]">
                Resumen Final de Liquidación (Nómina / Transferencia)
              </span>
              <div className="text-2xl font-extrabold font-mono tracking-tight text-white print:text-base">
                €{finalTransferToDriver.toFixed(2)}
              </div>
              <p className="text-[11px] text-gray-300 font-mono print:text-[8px]">
                Tope (€{cappedPayrollTransfer.toFixed(2)}) − seguro médico (€{healthInsuranceValue.toFixed(2)}) + propina (€{tipsValue.toFixed(2)}).
              </p>
            </div>

            <div className="flex flex-wrap gap-3 text-xs font-mono border-t md:border-t-0 md:border-l border-gray-800 pt-3 md:pt-0 md:pl-4 print:border-t-0 print:border-l print:pt-0 print:pl-3 print:gap-2 print:text-[8.5px]">
              <div className="bg-gray-900 px-3 py-1.5 border border-gray-800 print:px-2 print:py-1">
                <span className="text-gray-400 block text-[9px] print:text-[7px]">PAGADO EN MANO / METÁLICO</span>
                <strong className="text-white text-sm print:text-xs">€{finalCashInHand.toFixed(2)}</strong>
              </div>
              <div className="bg-gray-900 px-3 py-1.5 border border-gray-800 print:px-2 print:py-1">
                <span className="text-gray-400 block text-[9px] print:text-[7px]">ADELANTOS DESCONTADOS</span>
                <strong className="text-amber-300 text-sm print:text-xs">€{advancesValue.toFixed(2)}</strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-12 text-center print:mt-2 print:gap-6 print:break-inside-avoid">
            <div>
              <div className="border-b border-black mb-1 h-10 print:h-5"></div>
              <p className="font-bold">Firma del Empleador</p>
              <p className="text-[10px] text-gray-500 print:text-[8px]">{selectedEmployer?.name}</p>
            </div>
            <div>
              <div className="border-b border-black mb-1 h-10 print:h-5"></div>
              <p className="font-bold">Firma del Conductor / Empleado</p>
              <p className="text-[10px] text-gray-500 print:text-[8px]">{emp.lastName}, {emp.firstName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}