import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, BookUser, CalendarDays, LogOut, RefreshCw, Search, ShieldAlert, UserRoundCheck } from 'lucide-react';
import { UserAddress, UserProfile } from '../../types';
import { api } from '../../services/api';
import { hardware } from '../../services/hardware';
import { alertAction, confirmAction } from '../../utils/appDialogs';
import { realtimeWS } from '../../services/websocket';
import { SignatureCapture } from '../Common/SignatureCapture';
import { generateQRCodeDataUrl } from '../../utils/qrGenerator';
import { AddressFields, addressFromSaved, formatAddress } from '../Common/AddressFields';
import { MobileInput, mobileDigits, SUFFIXES, todayInManila } from '../Common/IdentityFields';
import { VisitorIdDocumentCapture } from '../Common/VisitorIdDocumentCapture';
import { FINGERPRINT_ENABLED } from '../../../../shared/hardware-features';

type Mode = 'PDL' | 'GUEST' | 'ACTIVE';
type Person = { fullName: string; gender: string; address: string; addressDetails: UserAddress; age: string; contactNumber: string };
type GuestName = { firstName: string; middleName: string; lastName: string; suffix: string };
const blank: Person = { fullName: '', gender: '', address: '', addressDetails: addressFromSaved(), age: '', contactNumber: '' };
const blankGuestName: GuestName = { firstName: '', middleName: '', lastName: '', suffix: '' };
const GUEST_QR_PREFIX = 'GUEST:';
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const formatDuration = (row: any) => {
  if (!row.time_out) return row.time_in ? 'Currently inside' : 'Not checked in';
  const seconds = Number(row.duration_seconds ?? ((new Date(row.time_out).getTime() - new Date(row.time_in).getTime()) / 1000));
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const totalMinutes = Math.floor(seconds / 60), days = Math.floor(totalMinutes / 1440), hours = Math.floor((totalMinutes % 1440) / 60), minutes = totalMinutes % 60;
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', `${minutes}m`].filter(Boolean).join(' ');
};

export function VisitorOperationsDesk({ user }: { user: UserProfile }) {
  const [mode, setMode] = useState<Mode>('PDL');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [identityDocument, setIdentityDocument] = useState<any>(null);
  const [identityDocumentLoading, setIdentityDocumentLoading] = useState(false);
  const [guestTicket, setGuestTicket] = useState<any>(null);
  const [guestTicketQr, setGuestTicketQr] = useState('');
  const [guestTicketCandidate, setGuestTicketCandidate] = useState<any>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<any>(null);
  const [scanPurpose, setScanPurpose] = useState<'PDL' | 'GUEST_CHECKIN' | 'CHECKOUT'>('PDL');
  const [pdlScannedToken, setPdlScannedToken] = useState('');
  const [pdlId, setPdlId] = useState('');
  const [verification, setVerification] = useState<any>(null);
  const [person, setPerson] = useState<Person>(blank);
  const [guestName, setGuestName] = useState<GuestName>(blankGuestName);
  const [purpose, setPurpose] = useState('');
  const [signature, setSignature] = useState('');
  const [active, setActive] = useState<any[]>([]);
  const [activeSearch, setActiveSearch] = useState('');
  const [activePage, setActivePage] = useState(1);
  const [today, setToday] = useState<any>({ date: '', weekday: 0, visits: [] });
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [recent, setRecent] = useState<any[]>([]);
  const [recentSearch, setRecentSearch] = useState('');
  const [appliedRecentSearch, setAppliedRecentSearch] = useState('');
  const [recentPage, setRecentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [saving, setBusy] = useState(false);
  const [enrollmentId, setEnrollmentId] = useState('');
  const pendingEnrollment = useRef('');
  const busy = saving || (FINGERPRINT_ENABLED && Boolean(enrollmentId));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [scanId, setScanId] = useState('');
  const usbScannerInput = useRef<HTMLInputElement>(null);
  const usbScannerBuffer = useRef('');
  const [searchedQuery, setSearchedQuery] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lookupVersion = useRef(0);
  const input = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900';

  const loadDesk = useCallback(async (historyQuery = appliedRecentSearch) => {
    try {
      const [activeRows, todayRows, recentRows] = await Promise.all([
        api.getActiveRecordVisits(), api.getTodayPdlVisitors(), api.getRecentRecordVisits(historyQuery),
      ]);
      setActive(activeRows);
      setToday(todayRows);
      setRecent(recentRows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not refresh visitor activity.');
    }
  }, [appliedRecentSearch]);
  useEffect(() => { void loadDesk(); }, [loadDesk]);
  useEffect(() => realtimeWS.on('VISITOR_LOGS_UPDATED', () => { void loadDesk(); }), [loadDesk]);
  useEffect(() => {
    let current = true;
    if (mode !== 'GUEST' || guestTicket) return () => { current = false; };
    void api.getPendingGuestVisitTicket().then(async ticket => {
      if (current && ticket) { setGuestTicket(ticket); setGuestTicketQr(await generateQRCodeDataUrl(`${GUEST_QR_PREFIX}${ticket.qrToken}`)); }
    }).catch(() => {});
    return () => { current = false; };
  }, [mode, guestTicket]);

  useEffect(() => {
    let current = true;
    setIdentityDocument(null);
    if (!selected?.id || mode !== 'PDL') { setIdentityDocumentLoading(false); return () => { current = false; }; }
    setIdentityDocumentLoading(true);
    void api.getVisitorIdentityDocument(String(selected.id), 'worker').then(document => {
      if (current) setIdentityDocument(document);
    }).catch(() => { if (current) setIdentityDocument(null); }).finally(() => { if (current) setIdentityDocumentLoading(false); });
    return () => { current = false; };
  }, [selected?.id, mode]);

  useEffect(() => { if (mode === 'PDL') hardware.connect(); }, [mode]);

  const showScanError = useCallback((message: string) => {
    setError(message);
    void alertAction(message, { title: 'QR scan failed', tone: 'danger' });
  }, []);

  const choose = useCallback((row: any, scannedToken = '') => {
    setSelected(row);
    setIdentityDocument(null);
    setIdentityDocumentLoading(true);
    setPdlScannedToken(scannedToken);
    setPerson({ fullName: row.full_name || '', gender: row.gender || '', address: row.address || '', addressDetails: addressFromSaved(row.address || '', row.addressDetails), age: row.age == null ? '' : String(row.age), contactNumber: mobileDigits(row.contact_number || '') });
    setPdlId(''); setVerification(null); setSignature(''); setError(''); setNotice('');
  }, []);
  const saveIdentityDocument = async (document: { idType: string; idNumber: string; imageDataUrl: string }) => {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      await api.saveVisitorIdentityDocument(String(selected.id), document, 'worker');
      setIdentityDocument(await api.getVisitorIdentityDocument(String(selected.id), 'worker'));
      setSelected((current: any) => current ? { ...current, has_identity_document: 1 } : current);
      setResults(rows => rows.map(row => String(row.id) === String(selected.id) ? { ...row, has_identity_document: 1 } : row));
      setNotice('Inspected ID photo saved. Staff can review it the next time this visitor’s QR is scanned.');
    } catch (cause) { throw new Error(cause instanceof Error ? cause.message : 'Could not save the inspected ID photo.'); }
    finally { setBusy(false); }
  };

  const findVisitor = useCallback(async (value: string, fromScanner = false) => {
    const version = ++lookupVersion.current;
    setSearchedQuery('');
    setError(''); setNotice(''); setSelected(null); setVerification(null);
    setPdlScannedToken(fromScanner ? value.trim() : '');
    setResults([]);
    setLoading(false);
    if (fromScanner && !/^[a-f0-9]{64}$/.test(value.trim())) {
      showScanError('Invalid code. Scan a visitor QR issued by this system.');
      return;
    }
    if (value.trim().length < 2) { setResults([]); return; }
    setLoading(true);
    try {
      const matches = await api.searchVisitorRecords(value.trim(), fromScanner);
      if (version !== lookupVersion.current) return;
      setResults(matches);
      if (!fromScanner) setSearchedQuery(value.trim());
      if (fromScanner && !matches.length) showScanError('QR not recognized. No active visitor record matches this code.');
      if (fromScanner && matches.length === 1) {
        const visitor = matches[0];
        choose(visitor, fromScanner ? value.trim() : '');
        if (visitor.facilityRestricted) {
          const message = `${visitor.full_name} has an active facility-wide restriction. Entry is not permitted.`;
          setError(message);
          void alertAction(message, { title: 'Visitor restricted', tone: 'danger' });
        } else if (active.some(row => String(row.visitor_record_id) === String(visitor.id))) {
          const message = `${visitor.full_name} is already checked in. Scan their QR only after starting Check out from Active Visitors.`;
          setError(message);
          void alertAction(message, { title: 'Visitor already inside', tone: 'warning' });
        } else {
          const approved = (visitor.assignments || []).filter((assignment: any) => assignment.status === 'APPROVED');
          if (approved.length === 1) {
            const assignment = approved[0];
            setPdlId(String(assignment.pdl_id));
            try {
              const result = await api.verifyVisitorForPdl(String(visitor.id), String(assignment.pdl_id));
              if (version !== lookupVersion.current) return;
              setVerification(result);
              const message = result.allowed ? `${visitor.full_name} is scheduled and approved to visit ${result.pdl?.pdl_name || assignment.pdl_name}. Review the saved ID, then capture the signature.` : `${visitor.full_name}: ${result.message}`;
              if (result.allowed) setNotice(message); else setError(message);
              void alertAction(message, { title: result.allowed ? 'Visitor authorized' : 'Entry blocked', tone: result.allowed ? 'success' : 'danger' });
            } catch (e) {
              const message = e instanceof Error ? e.message : 'Could not verify this visitor’s schedule.';
              setError(message);
            }
          } else {
            const message = approved.length > 1 ? `${visitor.full_name} is connected to two PDLs. Select which PDL they intend to visit.` : `${visitor.full_name} has no active PDL approval.`;
            setNotice(message);
            void alertAction(message, { title: approved.length > 1 ? 'Select assigned PDL' : 'No PDL approval', tone: approved.length > 1 ? 'success' : 'warning' });
          }
        }
      }
    }
    catch (e) {
      if (version === lookupVersion.current) {
        const message = e instanceof Error ? e.message : 'Visitor search failed.';
        if (fromScanner) showScanError(message); else setError(message);
      }
    }
    finally { if (version === lookupVersion.current) setLoading(false); }
  }, [active, choose, showScanError]);
  useEffect(() => () => {
    clearTimeout(searchTimer.current);
    ++lookupVersion.current;
  }, []);
  const updateQuery = (value: string) => {
    clearTimeout(searchTimer.current);
    ++lookupVersion.current;
    setQuery(value);
    setPdlScannedToken('');
    setSearchedQuery('');
    setResults([]); setSelected(null); setVerification(null);
    setError(''); setNotice(''); setLoading(false);
    if (value.trim().length >= 2) searchTimer.current = setTimeout(() => void findVisitor(value), 300);
  };
  const search = (e: React.FormEvent) => {
    e.preventDefault();
    clearTimeout(searchTimer.current);
    if (!busy && !scanId) void findVisitor(query);
  };
  useEffect(() => {
    const unsubscribe = hardware.onEvent(event => {
      if (FINGERPRINT_ENABLED && pendingEnrollment.current && event.requestId === pendingEnrollment.current) {
        if (event.type === 'FINGERPRINT_ENROLLED' || event.type === 'DEVICE_ERROR') {
          pendingEnrollment.current = '';
          setEnrollmentId('');
          if (event.type === 'FINGERPRINT_ENROLLED') {
            setSelected(row => row && { ...row, has_fingerprint: true });
            setResults(rows => rows.map(row => row.id === selected?.id ? { ...row, has_fingerprint: true } : row));
            setNotice('Fingerprint enrolled for this visitor.');
          } else {
            setNotice('');
            setError(String(event.payload.message || 'Fingerprint enrollment failed.'));
          }
        }
        return;
      }
    });
    return () => { unsubscribe(); };
  }, [findVisitor, selected?.id, showScanError]);
  useEffect(() => {
    if (!FINGERPRINT_ENABLED || !enrollmentId) return;
    const timeout = setTimeout(() => {
      pendingEnrollment.current = '';
      setEnrollmentId('');
      setNotice('');
      setError('No enrollment confirmation received. Search for the visitor again to refresh enrollment status.');
    }, 90000);
    return () => clearTimeout(timeout);
  }, [enrollmentId]);
  useEffect(() => {
    if (!scanId) return;
    const timeout = setTimeout(() => {
      if (scanId !== 'usb') return;
      setScanId('');
      usbScannerBuffer.current = '';
      if (usbScannerInput.current) usbScannerInput.current.value = '';
      showScanError('The USB scanner did not send a result. Check that it sends Enter after the QR data, then try again.');
    }, 23000);
    return () => clearTimeout(timeout);
  }, [scanId, showScanError]);
  const beginScan = (purpose: 'PDL' | 'GUEST_CHECKIN' | 'CHECKOUT') => {
    clearTimeout(searchTimer.current);
    setSearchedQuery('');
    setError(''); setNotice(''); setResults([]); setSelected(purpose === 'PDL' ? selected : null); setVerification(null);
    usbScannerBuffer.current = '';
    setScanPurpose(purpose);
    setScanId('usb');
    window.setTimeout(() => usbScannerInput.current?.focus(), 0);
  };
  const scanQr = () => beginScan('PDL');
  const switchMode = (next: Mode) => {
    clearTimeout(searchTimer.current);
    ++lookupVersion.current;
    setScanId('');
    setLoading(false);
    setMode(next); setSelected(null); setIdentityDocument(null); setVerification(null); setSignature(''); setPurpose(''); setGuestTicketCandidate(null); setCheckoutTarget(null); setPdlScannedToken('');
    setPerson(blank); setError(''); setNotice('');
    if (next === 'GUEST' && !guestTicket) setGuestName(blankGuestName);
  };
  const verify = async () => {
    if (!selected || !pdlId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.verifyVisitorForPdl(String(selected.id), pdlId);
      setVerification(result);
      if (result.allowed) setNotice(result.message); else setError(result.message);
      void alertAction(result.message, {
        title: result.allowed ? 'Visitor authorized' : 'Entry blocked',
        tone: result.allowed ? 'success' : 'danger',
      });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not verify visitor authorization.'); }
    finally { setBusy(false); }
  };
  const printId = async () => {
    if (!selected || (mode === 'PDL' && !verification?.allowed)) return;
    const w = window.open('', '_blank', 'width=720,height=520');
    if (!w) { setError('Allow the print window to open, then try again.'); return; }
    setBusy(true); setError('');
    try {
      const row = mode === 'PDL'
        ? await api.requestWorkerVisitorQr(String(selected.id), pdlId)
        : await api.getVisitorQrIdentity(String(selected.id), 'worker');
      if (mode === 'PDL') {
        setSelected(current => ({ ...current, has_qr_identity: true }));
        setResults(rows => rows.map(result => result.id === selected.id ? { ...result, has_qr_identity: true } : result));
      }
      const qr = await generateQRCodeDataUrl(row.qr_token);
      w.document.write(`<!doctype html><html><head><title>${esc(row.visitor_code)} Visitor ID</title><style>@page{size:85mm 54mm;margin:0}*{box-sizing:border-box}body{margin:0;font:12px Arial;color:#111}.card{width:85mm;height:54mm;padding:5mm;border:1px solid #172554;display:grid;grid-template-columns:1fr 28mm;gap:3mm;align-items:center}.brand{font-size:10px;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;color:#1e3a8a}.name{font-size:17px;font-weight:bold;margin:5mm 0 2mm}.detail{font-size:10px;margin-top:2mm}.qr{width:28mm;height:28mm}</style></head><body><article class="card"><section><div class="brand">BJMP Imus · Visitor Identification</div><div class="name">${esc(row.full_name)}</div><strong>${esc(row.visitor_code)}</strong><div class="detail">${esc(row.gender)} · Age ${esc(row.age)}</div><div class="detail">${esc(row.address)}</div></section><img class="qr" src="${qr}" alt="QR"></article><script>window.onload=()=>window.print()</script></body></html>`);
      w.document.close();
    } catch (e) {
      w.close();
      setError(e instanceof Error ? e.message : 'Could not retrieve the visitor ID.');
    }
    finally { setBusy(false); }
  };
  const enrollFingerprint = () => {
    // Retained for future use. The shared feature flag disables this operation.
    if (!FINGERPRINT_ENABLED) return;
    if (!selected || !verification?.allowed || selected.has_fingerprint || busy || scanId) return;
    if (!window.confirm(`Have you checked the original ID and confirmed it belongs to ${selected.full_name}?`)) return;
    setError(''); setNotice('');
    const requestId = crypto.randomUUID();
    pendingEnrollment.current = requestId;
    try {
      hardware.command('FINGERPRINT_ENROLL', { visitorId: String(selected.id), pdlId }, requestId);
      setEnrollmentId(requestId);
      setNotice('Place the visitor’s finger on the scanner, lift it, then scan the same finger again when prompted.');
    } catch (e) {
      pendingEnrollment.current = '';
      setError(e instanceof Error ? e.message : 'Could not start fingerprint enrollment.');
    }
  };
  const checkIn = async () => {
    if (!signature) { setError('Capture the visitor signature before check-in.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      if (mode === 'PDL') {
        if (!selected || !pdlId || !verification?.allowed || !pdlScannedToken) throw new Error('Scan the visitor’s QR code, then verify an approved PDL and visitation day before check-in.');
        const result = await api.checkInPdlVisitor({ visitorId: String(selected.id), pdlId, qrToken: pdlScannedToken, signatureData: signature });
        setNotice(`${selected.full_name} checked in to visit ${verification.pdl.pdl_name} at ${new Date(result.timeIn).toLocaleTimeString()}.`);
        setSelected(null); setIdentityDocument(null); setVerification(null); setPdlId(''); setPdlScannedToken(''); setQuery(''); setResults([]); setSearchedQuery(''); setSignature('');
      } else {
        if (guestTicket) throw new Error('This Guest Visitor already has a temporary QR ticket. Scan that ticket to check in.');
        if (!purpose.trim()) throw new Error('Enter the purpose of visit.');
        const fullName = [guestName.firstName, guestName.middleName, guestName.lastName, guestName.suffix].filter(Boolean).join(' ');
        const result = await api.createGuestVisitTicket({ ...person, ...guestName, fullName, address: formatAddress(person.addressDetails), contactNumber: person.contactNumber ? `+63${person.contactNumber}` : '', age: Number(person.age), purposeOfVisit: purpose, signatureData: signature });
        setGuestTicket(result);
        setGuestTicketQr(await generateQRCodeDataUrl(`${GUEST_QR_PREFIX}${result.qrToken}`));
        setNotice(`Same-day Guest Visitor QR ticket ${result.guestTicketCode} created. Scan it to record check-in.`);
      }
      await loadDesk();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not record the check-in.'); }
    finally { setBusy(false); }
  };
  const confirmGuestCheckIn = async () => {
    if (!guestTicketCandidate?.qrToken || guestTicketCandidate.action !== 'CHECK_IN') return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.checkInGuestVisitTicket(String(guestTicketCandidate.id), guestTicketCandidate.qrToken);
      setNotice(`${guestTicketCandidate.visitor_name} checked in as a Guest Visitor at ${new Date(result.timeIn).toLocaleTimeString()}.`);
      setGuestTicket(null); setGuestTicketQr(''); setGuestTicketCandidate(null); setPerson(blank); setGuestName(blankGuestName); setPurpose(''); setSignature('');
      await loadDesk();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check in the Guest Visitor.'); }
    finally { setBusy(false); }
  };
  const downloadGuestTicketQr = () => {
    if (!guestTicketQr || !guestTicket?.guestTicketCode) return;
    const anchor = document.createElement('a');
    anchor.href = guestTicketQr;
    anchor.download = `${guestTicket.guestTicketCode}-same-day-QR.png`;
    anchor.click();
  };
  const checkout = async (row: any, qrToken: string) => {
    const type = row.visit_type === 'PDL Visitor' ? 'PDL' : 'GUEST';
    if (!await confirmAction(`Record check-out for ${row.visitor_name}?`, { title: 'Confirm visitor check-out', confirmLabel: 'Record check-out', tone: 'warning' })) return;
    setBusy(true); setError(''); setNotice('');
    try { await api.checkOutRecordVisit(type, String(row.id), qrToken); setNotice(`${row.visit_type} check-out recorded for ${row.visitor_name}.`); setCheckoutTarget(null); setScanPurpose('PDL'); await loadDesk(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not record the check-out.'); }
    finally { setBusy(false); }
  };
  const beginCheckoutScan = (row: any) => {
    setCheckoutTarget(row);
    setNotice(`Scan ${row.visit_type === 'Guest Visitor' ? 'the same-day Guest Visitor QR ticket' : 'the visitor’s permanent QR'} for ${row.visitor_name} to continue check-out.`);
    beginScan('CHECKOUT');
  };
  const handleScannedQr = async (token: string) => {
    const isGuestQr = token.startsWith(GUEST_QR_PREFIX);
    const qrToken = isGuestQr ? token.slice(GUEST_QR_PREFIX.length) : token;
    if (!/^[a-f0-9]{64}$/.test(qrToken)) { setError('Invalid code. Scan a QR issued by this system.'); return; }
    if (scanPurpose === 'PDL') { if (isGuestQr) { setError('This is a same-day Guest Visitor QR. Use Guest Visitor check-in or the active check-out list.'); return; } setQuery(''); await findVisitor(qrToken, true); return; }
    if (scanPurpose === 'GUEST_CHECKIN') {
      setLoading(true); setError(''); setNotice('');
      try {
        const ticket = await api.lookupGuestVisitTicket(qrToken);
        if (ticket.action !== 'CHECK_IN') throw new Error('This Guest Visitor ticket is already checked in. Use Active Visitors and scan it for check-out.');
        setGuestTicketCandidate({ ...ticket, qrToken });
        setNotice(`Ticket verified for ${ticket.visitor_name}. Confirm the Guest Visitor check-in below.`);
      } catch (e) { setError(e instanceof Error ? e.message : 'Could not verify this Guest Visitor ticket.'); }
      finally { setLoading(false); setScanId(''); setScanPurpose('PDL'); }
      return;
    }
    const target = checkoutTarget;
    if (!target) { setError('Choose an active visit before scanning for check-out.'); setScanId(''); setScanPurpose('PDL'); return; }
    setLoading(true); setError('');
    try {
      if (target.visit_type === 'PDL Visitor') {
        if (isGuestQr) throw new Error('This is a Guest Visitor ticket, not the permanent QR for this PDL visit.');
        const found = await api.searchVisitorRecords(qrToken, true);
        if (!found.some((visitor: any) => String(visitor.id) === String(target.visitor_record_id))) throw new Error('This QR code does not match the visitor in the selected active check-in.');
      } else {
        const ticket = await api.lookupGuestVisitTicket(qrToken);
        if (ticket.action !== 'CHECK_OUT' || String(ticket.id) !== String(target.id)) throw new Error('This QR code does not match an active check-in for the selected Guest Visitor.');
      }
      await checkout(target, qrToken);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not verify the QR for check-out.'); }
    finally { setLoading(false); setScanId(''); setScanPurpose('PDL'); }
  };
  const personFields = (readOnly: boolean, includeName = true) => <div className="grid gap-3 sm:grid-cols-2">
    {includeName && <label className="text-sm">Name of visitor<input required readOnly={readOnly} className={`${input} ${readOnly ? 'bg-slate-50' : ''}`} value={person.fullName} onChange={e => setPerson({ ...person, fullName: e.target.value })}/></label>}
    <label className="text-sm">Sex<select required disabled={readOnly} className={`${input} ${readOnly ? 'bg-slate-50' : ''}`} value={person.gender} onChange={e => setPerson({ ...person, gender: e.target.value })}><option value="">Select sex</option><option value="Male">Male</option><option value="Female">Female</option><option value="Prefer not to say">Prefer not to say</option>{person.gender && !['Male', 'Female', 'Prefer not to say'].includes(person.gender) && <option value={person.gender}>{person.gender}</option>}</select></label>
    {readOnly ? <label className="text-sm sm:col-span-2">Address<textarea required readOnly rows={2} className={`${input} bg-slate-50`} value={person.address}/></label> : <div className="sm:col-span-2"><AddressFields value={person.addressDetails} onChange={addressDetails => setPerson(current => ({ ...current, addressDetails, address: formatAddress(addressDetails) }))} legend="Visitor residential address *" className={input}/></div>}
    <label className="text-sm">Age<input required type="number" min="18" max="125" readOnly={readOnly} className={`${input} ${readOnly ? 'bg-slate-50' : ''}`} value={person.age} onChange={e => setPerson({ ...person, age: e.target.value })}/></label>
    <label className="text-sm">Contact No.<MobileInput required readOnly={readOnly} className={`${input} ${readOnly ? 'bg-slate-50' : ''}`} value={person.contactNumber} onChange={contactNumber => setPerson(current => ({ ...current, contactNumber }))}/></label>
  </div>;
  const approvedAssignments = (selected?.assignments || []).filter((assignment: any) => assignment.status === 'APPROVED' && !assignment.pdl_archived && assignment.pdl_status === 'In Custody');
  const hasApprovedPdlConnection = (selected?.assignments || []).some((assignment: any) => assignment.status === 'APPROVED');
  const activeVisit = selected ? active.find(row => String(row.visitor_record_id) === String(selected.id)) : undefined;
  const scheduleTerm = scheduleSearch.trim().toLowerCase();
  const pdlScheduleGroups: any[] = Object.values((today.visits || []).reduce((groups: Record<string, any>, row: any) => {
    const key = String(row.pdl_id || row.pdl_number || row.pdl_name);
    if (!groups[key]) groups[key] = { id: key, name: row.pdl_name, number: row.pdl_number, visitors: [] };
    groups[key].visitors.push(row);
    return groups;
  }, {} as Record<string, any>));
  const filteredPdlSchedule = pdlScheduleGroups.filter(group => `${group.name || ''} ${group.number || ''}`.toLowerCase().includes(scheduleTerm));
  const filteredActive = active.filter(row => `${row.visitor_name} ${row.visitor_code || ''} ${row.contact_number || ''} ${row.pdl_name || ''} ${row.purpose_of_visit || ''}`.toLowerCase().includes(activeSearch.trim().toLowerCase()));
  const activePages = Math.max(1, Math.ceil(filteredActive.length / 10));
  const visibleActive = filteredActive.slice((activePage - 1) * 10, activePage * 10);
  const recentPages = Math.max(1, Math.ceil(recent.length / 10));
  const visibleRecent = recent.slice((recentPage - 1) * 10, recentPage * 10);

  return <main className="visitor-operations-desk min-h-screen bg-slate-100 px-4 py-7 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Visitor verification and gate logs</p><h1 className="mt-1 text-3xl font-extrabold text-slate-900">Worker Desk</h1><p className="mt-1 text-sm text-slate-600">Welcome, {user.firstName}. Record each visit on its separate form.</p></div><button type="button" onClick={() => window.location.reload()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-40"><RefreshCw size={15}/>Refresh</button></header>
      <nav className="flex flex-wrap gap-2" aria-label="Visitor workflows"><button disabled={busy || loading} aria-pressed={mode === 'PDL'} onClick={() => switchMode('PDL')} className={`rounded-lg px-4 py-2 text-sm font-bold ${mode === 'PDL' ? 'bg-blue-700 text-white' : 'border border-slate-300 bg-white'}`}>PDL Visitation</button><button disabled={busy || loading} aria-pressed={mode === 'GUEST'} onClick={() => switchMode('GUEST')} className={`rounded-lg px-4 py-2 text-sm font-bold ${mode === 'GUEST' ? 'bg-blue-700 text-white' : 'border border-slate-300 bg-white'}`}>Jail / Guest Visitor</button><button disabled={busy || loading} aria-pressed={mode === 'ACTIVE'} onClick={() => switchMode('ACTIVE')} className={`rounded-lg px-4 py-2 text-sm font-bold ${mode === 'ACTIVE' ? 'bg-blue-700 text-white' : 'border border-slate-300 bg-white'}`}>Active Visitors</button></nav>
      <section className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-200 bg-white p-4"><span className="text-xs text-slate-500">Currently checked in</span><strong className="mt-1 block text-2xl">{active.length}</strong></div><div className="rounded-xl border border-slate-200 bg-white p-4"><span className="text-xs text-slate-500">PDL Visitor entries</span><strong className="mt-1 block text-2xl">{active.filter(x => x.visit_type === 'PDL Visitor').length}</strong></div><div className="rounded-xl border border-slate-200 bg-white p-4"><span className="text-xs text-slate-500">Guest Visitor entries</span><strong className="mt-1 block text-2xl">{active.filter(x => x.visit_type === 'Guest Visitor').length}</strong></div></section>
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}{notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <input ref={usbScannerInput} aria-label="USB QR scanner input" tabIndex={-1} autoComplete="off" className="pointer-events-none fixed left-[-10000px] top-0 h-px w-px opacity-0" onChange={e => { usbScannerBuffer.current = e.target.value; }} onKeyDown={e => { if (e.key !== 'Enter' || scanId !== 'usb') return; e.preventDefault(); const code = usbScannerBuffer.current.trim(); usbScannerBuffer.current = ''; e.currentTarget.value = ''; setScanId(''); clearTimeout(searchTimer.current); void handleScannedQr(code); }} />
      {mode === 'ACTIVE' && <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-bold">Active check-ins</h2><p className="text-xs text-slate-500">Select Check out to start QR verification. The visit is recorded only after the same QR is scanned and confirmed.</p></div><label className="w-full text-xs font-semibold text-slate-700 sm:w-72">Find checked-in visitor<input type="search" value={activeSearch} onChange={e => {setActiveSearch(e.target.value);setActivePage(1)}} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="Visitor name, ID, contact, or PDL"/></label></div><div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Type / visitor</th><th className="p-3">PDL / purpose</th><th className="p-3">Date and time in</th><th className="p-3">Time out</th><th className="p-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleActive.map(row => <tr key={`${row.visit_type}-${row.id}`}><td className="p-3"><strong>{row.visit_type}</strong><span className="block">{row.visitor_name}</span><span className="block text-xs text-slate-500">{row.visitor_code || 'No permanent Visitor ID'} · {row.contact_number}</span></td><td className="p-3">{row.pdl_name || row.purpose_of_visit || '—'}<span className="block text-xs text-slate-500">{row.relationship || row.cell_number || ''}</span></td><td className="p-3">{String(row.visit_date).slice(0, 10)}<span className="block text-xs text-slate-500">{new Date(row.time_in).toLocaleTimeString()}</span></td><td className="p-3">—</td><td className="p-3"><button onClick={() => beginCheckoutScan(row)} disabled={busy || loading || Boolean(scanId)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><LogOut size={13}/>{checkoutTarget?.id === row.id && scanId ? 'Waiting for QR…' : 'Check out'}</button></td></tr>)}{filteredActive.length > 0 && !visibleActive.length && <tr><td colSpan={5} className="p-5 text-center text-slate-500">No active visitors on this page.</td></tr>}{!filteredActive.length && <tr><td colSpan={5} className="p-5 text-center text-slate-500">No active visitors match that name.</td></tr>}</tbody></table></div><div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-600"><span>Page {activePage} of {activePages} · {filteredActive.length} active check-ins</span><div className="flex gap-2"><button disabled={activePage<=1} onClick={()=>setActivePage(page=>Math.max(1,page-1))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={activePage>=activePages} onClick={()=>setActivePage(page=>Math.min(activePages,page+1))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button></div></div></section>}
      {mode !== 'ACTIVE' && <section className={`grid gap-5 ${mode === 'GUEST' ? 'lg:grid-cols-1' : 'lg:grid-cols-[minmax(300px,.8fr)_minmax(400px,1.2fr)]'}`}>
        {mode === 'PDL' && <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"><div><h2 className="text-lg font-bold">Find approved PDL visitor</h2><p className="mt-1 text-xs text-slate-500">Search a record or scan the visitor’s permanent QR code. Check-in requires a QR scan.</p></div><button type="button" onClick={scanQr} disabled={busy || Boolean(scanId) || loading} className="rounded-lg border border-blue-700 px-3 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50">{scanId && scanPurpose === 'PDL' ? 'Waiting for USB QR scanner…' : 'Scan QR (USB GM65)'}</button><form onSubmit={search} className="flex items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">Visitor name or Visitor ID<input value={query} disabled={busy || Boolean(scanId)} onChange={e => updateQuery(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" placeholder="Search by name or Visitor ID"/></label><button disabled={busy || Boolean(scanId) || loading} className="rounded-lg bg-blue-700 px-3 text-white disabled:opacity-50"><Search size={17}/><span className="sr-only">Search visitors</span></button></form>{scanId && <p className="text-xs text-blue-700">Scan with GM65 in USB keyboard/HID mode; set its suffix to Enter.</p>}{loading && <p className="text-xs text-slate-500">Searching…</p>}
          <div className="max-h-[420px] space-y-2 overflow-auto">{results.map(row => <button key={row.id} disabled={busy || loading || Boolean(scanId)} onClick={() => choose(row)} className={`w-full rounded-lg border p-3 text-left ${String(selected?.id) === String(row.id) ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}><span className="flex items-center justify-between gap-2"><strong>{row.full_name}</strong>{row.facilityRestricted ? <ShieldAlert size={16} className="text-rose-700"/> : row.has_qr_identity ? <BadgeCheck size={16} className="text-emerald-700"/> : null}</span><span className="block text-xs text-slate-500">{row.visitor_code} · {row.gender} · Age {row.age ?? '—'}</span>{row.facilityRestricted && <span className="mt-1 block text-xs font-bold text-rose-700">FACILITY-WIDE RESTRICTION</span>}</button>)}{searchedQuery === query.trim() && searchedQuery.length > 1 && !loading && !results.length && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No visitor record found.</p>}</div>
        </div>}
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">{mode === 'PDL' ? 'PDL Visitor form' : 'Jail Visitor form'}</p><h2 className="mt-1 text-lg font-bold">{mode === 'PDL' ? 'Check in an approved PDL Visitor' : 'Create a same-day Guest Visitor ticket'}</h2></div></div>
          {mode === 'PDL' && <>
            {!selected && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Select the visitor record first. Only an active approved PDL assignment can be checked in.</p>}
            {selected && <><div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{selected.full_name} · {selected.visitor_code}</strong><span className={selected.has_qr_identity ? 'text-xs font-bold text-emerald-700' : 'text-xs font-bold text-rose-700'}>{selected.has_qr_identity ? 'QR identity exists' : 'No approved PDL QR identity'}</span></div>{selected.facilityRestricted && <p className="mt-2 text-sm font-bold text-rose-700">FACILITY-WIDE RESTRICTION: Entry is not permitted.</p>}</div>
              <div className="rounded-lg border border-slate-200 bg-white p-3"><h3 className="mb-2 text-sm font-bold">ID inspected and stored</h3>{identityDocumentLoading ? <p className="text-xs text-slate-600">Loading saved ID photo…</p> : identityDocument?<div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]"><div><strong className="block text-sm">{identityDocument.id_type}</strong><span className="block text-xs text-slate-600">ID number: {identityDocument.id_number}</span><span className="mt-1 block text-xs text-emerald-700">Saved identity photo is ready for visual comparison.</span></div><img src={identityDocument.image_data_url} alt={`Saved ID photo for ${selected.full_name}`} className="max-h-48 w-full rounded border border-slate-200 object-contain"/></div>:hasApprovedPdlConnection?<VisitorIdDocumentCapture onSave={saveIdentityDocument} saving={busy}/>:<p className="text-xs text-slate-600">Save an inspected ID photo after this visitor has an approved PDL connection.</p>}</div>
              <fieldset className="space-y-2" disabled={busy || Boolean(activeVisit)}>
                <legend className="text-sm font-bold text-slate-900">Approved PDLs and visiting days</legend>
                {approvedAssignments.length === 0 && <p className="text-sm text-slate-600">This visitor has no current approved PDL assignments.</p>}
                {approvedAssignments.map((assignment: any) => (
                  <label key={assignment.pdl_id} className="flex items-start gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-slate-900">
                    <input type="radio" name="worker-desk-pdl" className="mt-1" checked={String(assignment.pdl_id) === pdlId}
                      disabled={Boolean(assignment.restricted || selected.facilityRestricted)}
                      onChange={() => { setPdlId(String(assignment.pdl_id)); setVerification(null); setError(''); setNotice(''); }} />
                    <span>
                      <strong className="block text-sm">{assignment.pdl_name}</strong>
                      <span className="block text-xs text-slate-600">{assignment.relationship} · {assignment.weekday == null ? 'Visiting day not assigned' : `Every ${weekdays[Number(assignment.weekday)]}`}</span>
                      {(assignment.restricted || selected.facilityRestricted) && <span className="block text-xs font-bold text-rose-700">Entry restricted</span>}
                    </span>
                  </label>
                ))}
              </fieldset>
              {activeVisit && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-slate-900">
                <span className="text-sm">Checked in{activeVisit.pdl_name ? ` to visit ${activeVisit.pdl_name}` : ' as a guest'}.</span>
                <button type="button" onClick={() => beginCheckoutScan(activeVisit)} disabled={busy || loading || Boolean(scanId)} className="rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm font-bold text-slate-900 disabled:opacity-40">Start QR check-out</button>
              </div>}
              <button type="button" onClick={() => void verify()} disabled={busy || !pdlId || Boolean(activeVisit)} className="inline-flex items-center gap-2 rounded-lg border border-blue-700 px-3 py-2 text-sm font-bold text-blue-800 disabled:opacity-40"><UserRoundCheck size={16}/>Verify authorization and schedule</button>
              {verification && <div className={`rounded-lg p-3 text-sm ${verification.allowed ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}><strong>{verification.code}</strong><p className="mt-1">{verification.message}</p>{verification.pdl?.weekday != null && <p className="mt-1 text-xs">Assigned visitation day: {weekdays[verification.pdl.weekday]}</p>}{verification.pdl && <p className="mt-1 text-xs">PDL: {verification.pdl.pdl_name || '—'} · Cell: {verification.pdl.cell_dormitory || '—'} · Relationship: {verification.pdl.relationship || '—'}</p>}{verification.otherApprovedPdls?.length > 0 && <p className="mt-1 text-xs">Other PDL approvals remain separate and may still be valid.</p>}</div>}
              {verification?.allowed && <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void printId()} disabled={busy || Boolean(scanId)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-40">
                  <BookUser size={14}/>Print visitor QR ID
                </button>
                {FINGERPRINT_ENABLED && (selected.has_fingerprint
                  ? <span className="text-sm font-semibold text-emerald-700">Fingerprint enrolled</span>
                  : <button type="button" onClick={enrollFingerprint} disabled={busy || Boolean(scanId)} className="rounded-lg border border-blue-700 px-3 py-2 text-sm font-semibold text-blue-800 disabled:opacity-40">
                      {enrollmentId ? 'Waiting for fingerprint…' : 'Enroll fingerprint'}
                    </button>)}
              </div>}
              <div className="rounded-lg border border-slate-200 p-3 text-sm"><strong>Registration details</strong><div className="mt-2 grid gap-1 text-slate-600 sm:grid-cols-2"><span>Sex: {person.gender || '—'}</span><span>Age: {person.age || '—'}</span><span className="sm:col-span-2">Address: {person.address || '—'}</span><span>Contact: {person.contactNumber || '—'}</span><span>Relationship: {selected.assignments?.find((a: any) => String(a.pdl_id) === pdlId)?.relationship || '—'}</span><span className="sm:col-span-2">QR scan: {pdlScannedToken ? 'Verified for this visitor' : 'Required before check-in'}</span></div></div>
            </>}
          </>}
          {mode === 'GUEST' && <>{!guestTicket && <><div className="grid gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-4"><div><span className="block text-slate-500">Month &amp; Year</span><strong>{new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric',timeZone:'Asia/Manila'}).format(new Date())}</strong></div><div><span className="block text-slate-500">Date</span><strong>{todayInManila()}</strong></div><div><span className="block text-slate-500">Time In</span><strong>Set after QR check-in</strong></div><div><span className="block text-slate-500">Time Out</span><strong>Set after QR check-out</strong></div></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">First name *<input required maxLength={100} autoComplete="given-name" className={input} value={guestName.firstName} onChange={e=>setGuestName(current=>({...current,firstName:e.target.value}))}/></label><label className="text-sm">Middle name<input maxLength={100} autoComplete="additional-name" className={input} value={guestName.middleName} onChange={e=>setGuestName(current=>({...current,middleName:e.target.value}))}/></label><label className="text-sm">Last name *<input required maxLength={100} autoComplete="family-name" className={input} value={guestName.lastName} onChange={e=>setGuestName(current=>({...current,lastName:e.target.value}))}/></label><label className="text-sm">Suffix<select className={input} value={guestName.suffix} onChange={e=>setGuestName(current=>({...current,suffix:e.target.value}))}>{SUFFIXES.map(suffix=><option key={suffix||'none'} value={suffix}>{suffix||'None / Not Applicable'}</option>)}</select></label></div>{personFields(false,false)}<label className="block text-sm">Purpose of visit *<input required maxLength={255} className={input} value={purpose} onChange={e => setPurpose(e.target.value)}/></label><div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Enter the Guest/Jail Visitor details and capture their signature. The system creates a temporary QR ticket for today only; the ticket is not a permanent Visitor ID.</div><SignatureCapture value={signature} onChange={setSignature} label="Guest Visitor signature"/></>}{guestTicket && <div className="grid gap-4 rounded-lg border border-blue-200 bg-blue-50 p-4 sm:grid-cols-[150px_minmax(0,1fr)]"><img src={guestTicketQr} alt="Same-day Guest Visitor QR ticket" className="h-36 w-36 rounded bg-white p-2"/><div><strong className="block">Same-day Guest Visitor QR</strong><span className="mt-1 block text-sm">Ticket: {guestTicket.guestTicketCode}</span><span className="block text-xs text-slate-600">For {guestTicket.fullName}. Expires at the end of {guestTicket.visitDate}.</span><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={downloadGuestTicketQr} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Download QR ticket</button><button type="button" onClick={() => beginScan('GUEST_CHECKIN')} disabled={busy || Boolean(scanId)} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{scanId && scanPurpose === 'GUEST_CHECKIN' ? 'Waiting for Guest QR…' : 'Scan ticket to check in'}</button></div></div></div>}{guestTicketCandidate && <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Guest QR verified</p><strong className="block text-lg">{guestTicketCandidate.visitor_name}</strong><p className="text-sm">Guest ticket {guestTicketCandidate.guest_ticket_code} · {guestTicketCandidate.purpose_of_visit}</p><p className="text-xs text-slate-600">This ticket is valid for check-in today only. Check-out will require scanning the same ticket again.</p><button type="button" onClick={() => void confirmGuestCheckIn()} disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Confirm Guest Visitor check-in'}</button></div>}</>}
          {mode === 'PDL' && selected && <><div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Today’s check-in time is recorded automatically after QR scan, authorization checks, and signature confirmation. Check-out also requires scanning the same QR.</div><SignatureCapture value={signature} onChange={setSignature} label="Visitor signature"/><button onClick={() => void checkIn()} disabled={busy || Boolean(activeVisit) || !verification?.allowed || !identityDocument || !signature || !pdlScannedToken} className="w-full rounded-lg bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"><CalendarDays className="mr-2 inline" size={16}/>{busy ? 'Saving…' : 'Confirm PDL Visitor check-in'}</button></>}
          {mode === 'GUEST' && !guestTicket && <button onClick={() => void checkIn()} disabled={busy || !guestName.firstName.trim() || !guestName.lastName.trim() || !person.gender || !person.address || Number(person.age) < 18 || !person.contactNumber || !signature || !purpose.trim()} className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? 'Creating ticket…' : 'Create same-day Guest QR ticket'}</button>}
        </div>
      </section>}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Today’s PDL visitation schedule</h2>
            <p className="text-sm text-slate-500">{today.date} · {weekdays[today.weekday] || 'Today'} · {scheduleTerm ? `Showing ${filteredPdlSchedule.length} of ${pdlScheduleGroups.length}` : pdlScheduleGroups.length} PDL(s) scheduled today</p>
          </div>
          <label className="w-full text-xs font-semibold text-slate-700 sm:w-72">Find a PDL<input type="search" value={scheduleSearch} onChange={e => setScheduleSearch(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="PDL name or PDL ID"/></label>
        </div>
        <div className="mt-3 space-y-2">
          {filteredPdlSchedule.map(group => <details key={group.id} className="rounded-lg border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
              <span><strong className="block">{group.name}</strong><span className="text-xs text-slate-500">PDL ID: {group.number || '—'}</span></span>
              <span className="text-xs font-semibold text-blue-800">{group.visitors.length} approved visitor(s) · click to view</span>
            </summary>
            <div className="border-t border-slate-200 p-3">
              <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Approved visitor</th><th className="p-3">Relationship</th><th className="p-3">Entry status</th></tr></thead><tbody className="divide-y divide-slate-100">{group.visitors.map((row: any) => <tr key={row.id}><td className="p-3">{row.visitor_name}<span className="block text-xs text-slate-500">{row.visitor_code}</span></td><td className="p-3">{row.relationship || '—'}</td><td className="p-3">{row.facilityRestricted ? <strong className="text-rose-700">Facility restriction</strong> : row.restricted ? <strong className="text-rose-700">Restricted for this PDL</strong> : <span className="text-emerald-700">Approved for today</span>}</td></tr>)}</tbody></table></div>
            </div>
          </details>)}
          {!filteredPdlSchedule.length && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">{scheduleTerm && pdlScheduleGroups.length ? 'No PDLs match your search.' : 'No PDL visitors are scheduled for today.'}</p>}
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5"><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-bold">Recent visitor transactions</h2><p className="text-xs text-slate-500">Search saved check-in and check-out records by name, Visitor ID, contact, PDL, purpose, or date.</p></div><form onSubmit={e=>{e.preventDefault();setRecentPage(1);setAppliedRecentSearch(recentSearch)}} className="flex gap-2"><label className="text-xs font-semibold text-slate-700">Search visit history<input value={recentSearch} onChange={e=>setRecentSearch(e.target.value)} className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="Name, ID, PDL, or date"/></label><button className="self-end rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Search</button></form></div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Type / visitor</th><th className="p-3">PDL / purpose</th><th className="p-3">Check-in</th><th className="p-3">Check-out / duration</th><th className="p-3">Personnel</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleRecent.map(row => <tr key={`${row.visit_type}-${row.id}`}><td className="p-3"><strong>{row.visit_type}</strong><span className="block">{row.visitor_name}</span><span className="block text-xs text-slate-500">{row.visitor_code || 'No permanent Visitor ID'}</span></td><td className="p-3">{row.pdl_name || row.purpose_of_visit || '—'}<span className="block text-xs text-slate-500">{row.relationship || row.cell_number || ''}</span></td><td className="p-3 text-xs">{row.time_in ? new Date(row.time_in).toLocaleString() : '—'}<span className="block text-slate-500">By {row.checked_in_by_name || '—'}</span></td><td className="p-3 text-xs">{row.time_out ? new Date(row.time_out).toLocaleString() : '—'}<span className="block text-slate-500">Duration: {formatDuration(row)}</span><span className="block text-slate-500">By {row.checked_out_by_name || '—'}</span></td><td className="p-3 text-xs">In: {row.checked_in_by_name || '—'}<span className="block">Out: {row.checked_out_by_name || '—'}</span></td><td className="p-3">{row.time_out ? 'Checked out' : 'Currently inside'}</td></tr>)}{!recent.length && <tr><td colSpan={6} className="p-4 text-center text-slate-500">{appliedRecentSearch.trim()?'No visitor transactions match that search.':'No visitor transactions have been recorded.'}</td></tr>}</tbody></table></div><div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-600"><span>Page {recentPage} of {recentPages} · {recent.length} records loaded</span><div className="flex gap-2"><button disabled={recentPage<=1} onClick={()=>setRecentPage(page=>Math.max(1,page-1))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={recentPage>=recentPages} onClick={()=>setRecentPage(page=>Math.min(recentPages,page+1))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button></div></div></section>
    </div>
  </main>;
}
