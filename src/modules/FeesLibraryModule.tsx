import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Printer, RotateCcw, Wallet } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Payment, SCHOOL_ID, StudentFee } from '../types/school';
import { exportToCsv, formatLkr, sanitizeId } from '../lib/exportUtils';
import { SchoolCrest } from '../components/SchoolCrest';

export const FeesModule: React.FC = () => {
  const {
    students,
    feeStructures,
    studentFees,
    payments,
    schoolSettings,
    currentUser,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'invoices' | 'structures' | 'receipts'>('invoices');
  const [cat, setCat] = useState('');
  const [grade, setGrade] = useState('Grade 10');
  const [amountLkr, setAmountLkr] = useState(2500);

  const [assignStudentId, setAssignStudentId] = useState(students[0]?.id || '');
  const [assignCat, setAssignCat] = useState(feeStructures[0]?.category || 'Facilities & Development Fee');
  const [assignAmt, setAssignAmt] = useState(2500);
  const [assignDiscount, setAssignDiscount] = useState(0);

  const [payingFee, setPayingFee] = useState<StudentFee | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<Payment['method']>('Cash');
  const [payRef, setPayRef] = useState('');
  const [receiptPreview, setReceiptPreview] = useState<Payment | null>(null);

  const totals = useMemo(() => {
    const collected = payments.reduce((s, p) => s + (p.amountLkr || 0), 0);
    const outstanding = studentFees.reduce(
      (s, f) => s + (f.status === 'Waived' ? 0 : Math.max(0, f.amountLkr - (f.discountLkr || 0) - (f.paidLkr || 0))),
      0
    );
    return { collected, outstanding };
  }, [payments, studentFees]);

  const handleAddStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cat.trim()) return;
    const id = sanitizeId(`fs_${Date.now()}`);
    await saveRecord('fee_structures', id, {
      schoolId: SCHOOL_ID,
      category: cat.trim(),
      grade,
      amountLkr: Number(amountLkr),
      frequency: 'Annual',
      dueDate: new Date().toISOString().slice(0, 10),
    });
    notify('Fee structure added', 'success');
    setCat('');
  };

  const handleAssignFee = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === assignStudentId);
    if (!stu) return;
    const id = sanitizeId(`sf_${Date.now()}`);
    await saveRecord('student_fees', id, {
      schoolId: SCHOOL_ID,
      studentId: stu.id,
      admissionNumber: stu.admissionNumber,
      studentName: stu.fullName,
      className: stu.className,
      category: assignCat,
      amountLkr: Number(assignAmt),
      discountLkr: Number(assignDiscount) || 0,
      paidLkr: 0,
      dueDate: new Date().toISOString().slice(0, 10),
      status: 'Unpaid',
      createdAt: new Date().toISOString(),
    });
    notify(`Assigned ${formatLkr(assignAmt)} to ${stu.fullName}`, 'success');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingFee || payAmount <= 0) return;
    const receiptNo = `AF-RCP-${new Date().getFullYear()}-${String(payments.length + 1).padStart(4, '0')}`;
    if (payments.some((p) => p.receiptNumber === receiptNo)) {
      notify('Duplicate receipt conflict detected — please retry', 'error');
      return;
    }

    const payId = sanitizeId(`pay_${receiptNo}`);
    const now = new Date().toISOString();
    const payDoc: Omit<Payment, 'id'> = {
      schoolId: SCHOOL_ID,
      receiptNumber: receiptNo,
      studentFeeId: payingFee.id,
      studentId: payingFee.studentId,
      admissionNumber: payingFee.admissionNumber,
      studentName: payingFee.studentName,
      category: payingFee.category,
      amountLkr: Number(payAmount),
      method: payMethod,
      reference: payRef || 'Counter Payment',
      paidDate: now.slice(0, 10),
      collectedBy: currentUser?.displayName || 'Accountant',
      createdAt: now,
    };

    const nextPaid = (payingFee.paidLkr || 0) + Number(payAmount);
    const netDue = payingFee.amountLkr - (payingFee.discountLkr || 0);
    const nextStatus: StudentFee['status'] = nextPaid >= netDue ? 'Paid' : 'Partial';

    await saveRecord('payments', payId, payDoc as unknown as Record<string, unknown>);
    await saveRecord('student_fees', payingFee.id, {
      ...payingFee,
      paidLkr: nextPaid,
      status: nextStatus,
    });
    await logAudit('RECORD_FEE_PAYMENT', 'Fees', payId, `${receiptNo}: ${formatLkr(payAmount)} from ${payingFee.studentName}`);
    notify(`Payment recorded (${receiptNo})`, 'success');
    setReceiptPreview({ id: payId, ...payDoc });
    setPayingFee(null);
  };

  const handleWaive = async (fee: StudentFee) => {
    await saveRecord('student_fees', fee.id, { ...fee, status: 'Waived' });
    await logAudit('WAIVE_FEE', 'Fees', fee.id, `Waived ${fee.category} for ${fee.studentName}`);
    notify('Fee waived', 'info');
  };

  return (
    <div className="space-y-5">
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="af-card border border-[var(--af-border)] p-4">
          <div className="text-xs text-slate-500">Total Collected (LKR)</div>
          <div className="text-xl font-display font-semibold tabular-nums mt-1" style={{ color: 'var(--af-success)' }}>
            {formatLkr(totals.collected)}
          </div>
        </div>
        <div className="af-card border border-[var(--af-border)] p-4">
          <div className="text-xs text-slate-500">Outstanding Balances (LKR)</div>
          <div className="text-xl font-display font-semibold tabular-nums mt-1" style={{ color: 'var(--af-warning)' }}>
            {formatLkr(totals.outstanding)}
          </div>
        </div>
        <div className="af-card border border-[var(--af-border)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">Receipts Issued</div>
            <div className="text-xl font-display font-semibold tabular-nums mt-1">{payments.length}</div>
          </div>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'al-furkhan-fee-collection',
                ['Receipt No', 'Student', 'Category', 'Amount LKR', 'Method', 'Date'],
                payments.map((p) => [p.receiptNumber, p.studentName, p.category, p.amountLkr, p.method, p.paidDate])
              )
            }
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--af-border)] cursor-pointer"
          >
            Export Report
          </button>
        </div>
      </div>

      <div className="no-print flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit text-xs">
        {[
          { id: 'invoices', label: 'Student Fee Invoices' },
          { id: 'structures', label: 'Fee Categories & Structures' },
          { id: 'receipts', label: 'Payment History & Receipts' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
              tab === t.id ? 'bg-[var(--af-card-bg)] text-[var(--af-heading)] shadow-sm' : 'text-slate-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'invoices' && (
        <div className="no-print space-y-4">
          <form onSubmit={handleAssignFee} className="af-card border border-[var(--af-border)] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
            <div>
              <label className="block font-medium mb-1">Student</label>
              <select value={assignStudentId} onChange={(e) => setAssignStudentId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.admissionNumber})</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Fee Category</label>
              <input value={assignCat} onChange={(e) => setAssignCat(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            </div>
            <div>
              <label className="block font-medium mb-1">Amount (LKR)</label>
              <input type="number" value={assignAmt} onChange={(e) => setAssignAmt(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Discount (LKR)</label>
              <input type="number" value={assignDiscount} onChange={(e) => setAssignDiscount(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
            </div>
            <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer font-medium" style={{ backgroundColor: 'var(--af-primary)' }}>
              Assign Fee
            </button>
          </form>

          <div className="af-card border border-[var(--af-border)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--af-border)]">
                {studentFees.map((f) => {
                  const bal = Math.max(0, f.amountLkr - (f.discountLkr || 0) - (f.paidLkr || 0));
                  return (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-medium text-[var(--af-heading)]">{f.studentName} ({f.className})</td>
                      <td className="py-3 px-4">{f.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatLkr(f.amountLkr)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatLkr(f.paidLkr || 0)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{formatLkr(bal)}</td>
                      <td className="py-3 px-4">{f.status}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {f.status !== 'Paid' && f.status !== 'Waived' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPayingFee(f);
                                setPayAmount(bal);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-white rounded cursor-pointer mr-1.5"
                              style={{ backgroundColor: 'var(--af-primary)' }}
                            >
                              <Wallet size={12} />
                              <span>Pay</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleWaive(f)}
                              className="px-2 py-1 rounded border border-[var(--af-border)] cursor-pointer"
                            >
                              Waive
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'structures' && (
        <div className="no-print space-y-4">
          <form onSubmit={handleAddStructure} className="af-card border border-[var(--af-border)] p-4 flex flex-wrap gap-3 items-end text-xs">
            <input required placeholder="Category Name" value={cat} onChange={(e) => setCat(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input value={grade} onChange={(e) => setGrade(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input type="number" value={amountLkr} onChange={(e) => setAmountLkr(Number(e.target.value))} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
            <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Add Structure</button>
          </form>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {feeStructures.map((fs) => (
              <div key={fs.id} className="af-card border border-[var(--af-border)] p-4 text-xs">
                <div className="font-semibold text-[var(--af-heading)]">{fs.category}</div>
                <div className="text-slate-500 mt-0.5">{fs.grade} · {fs.frequency}</div>
                <div className="text-base font-mono font-semibold mt-2">{formatLkr(fs.amountLkr)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'receipts' && (
        <div className="no-print af-card border border-[var(--af-border)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <tr>
                <th className="py-3 px-4">Receipt No</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Amount (LKR)</th>
                <th className="py-3 px-4">Method &amp; Date</th>
                <th className="py-3 px-4 text-right">Print Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-mono font-medium">{p.receiptNumber}</td>
                  <td className="py-3 px-4">{p.studentName}</td>
                  <td className="py-3 px-4">{p.category}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{formatLkr(p.amountLkr)}</td>
                  <td className="py-3 px-4">{p.method} · {p.paidDate}</td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" onClick={() => setReceiptPreview(p)} className="inline-flex items-center gap-1 font-medium cursor-pointer" style={{ color: 'var(--af-link)' }}>
                      <Printer size={13} />
                      <span>Receipt</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pay Modal */}
      {payingFee && (
        <div className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">Record Payment — {payingFee.studentName}</h3>
            <div>Category: <strong>{payingFee.category}</strong></div>
            <div>
              <label className="block font-medium mb-1">Amount (LKR)</label>
              <input type="number" required min={1} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Payment Method</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as Payment['method'])} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Reference / Slip No</label>
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayingFee(null)} className="px-4 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Confirm Payment</button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Official Payment Receipt */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="print-area af-glass-modal bg-white text-[#222021] border border-slate-300 rounded-2xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center gap-3 border-b-2 pb-3" style={{ borderColor: '#801618' }}>
              <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={48} />
              <div>
                <div className="font-bold text-xs tracking-wide text-[#801618] uppercase">{schoolSettings.schoolName}</div>
                <div className="text-[10px] font-semibold tracking-wider text-[#B5882D] uppercase">{schoolSettings.subtitle}</div>
                <div className="text-[11px] text-slate-500">Official Payment Receipt (LKR)</div>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between"><span>Receipt No:</span><strong className="font-mono">{receiptPreview.receiptNumber}</strong></div>
              <div className="flex justify-between"><span>Date:</span><span className="font-mono">{receiptPreview.paidDate}</span></div>
              <div className="flex justify-between"><span>Student:</span><strong>{receiptPreview.studentName}</strong></div>
              <div className="flex justify-between"><span>Category:</span><span>{receiptPreview.category}</span></div>
              <div className="flex justify-between"><span>Method:</span><span>{receiptPreview.method}</span></div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t">
                <span>Amount Paid:</span>
                <span className="font-mono">{formatLkr(receiptPreview.amountLkr)}</span>
              </div>
            </div>
            <div className="no-print flex justify-end gap-2 pt-3 border-t">
              <button type="button" onClick={() => setReceiptPreview(null)} className="px-3 py-1.5 rounded border cursor-pointer">Close</button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 px-4 py-1.5 text-white rounded cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>
                <Printer size={13} />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const LibraryModule: React.FC = () => {
  const { libraryBooks, bookTransactions, students, saveRecord, notify } = useApp();
  const [bookCode, setBookCode] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [copies, setCopies] = useState(5);

  const [borrowBookId, setBorrowBookId] = useState(libraryBooks[0]?.id || '');
  const [borrowerName, setBorrowerName] = useState(students[0]?.fullName || '');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookCode.trim() || !title.trim()) return;
    const id = sanitizeId(`bk_${bookCode}`);
    await saveRecord('library_books', id, {
      schoolId: SCHOOL_ID,
      bookCode: bookCode.trim(),
      isbn,
      title: title.trim(),
      author: author.trim() || 'Unknown',
      category: 'General',
      totalCopies: Number(copies),
      availableCopies: Number(copies),
    });
    notify('Book registered in library', 'success');
    setBookCode('');
    setTitle('');
    setAuthor('');
  };

  const handleBorrow = async (e: React.FormEvent) => {
    e.preventDefault();
    const book = libraryBooks.find((b) => b.id === borrowBookId) || libraryBooks[0];
    if (!book || book.availableCopies <= 0) {
      notify('No available copies for this book', 'error');
      return;
    }
    const txId = sanitizeId(`btx_${Date.now()}`);
    await saveRecord('book_transactions', txId, {
      schoolId: SCHOOL_ID,
      bookId: book.id,
      bookTitle: book.title,
      borrowerName: borrowerName.trim() || 'Student',
      borrowDate: new Date().toISOString().slice(0, 10),
      dueDate,
      status: 'Borrowed',
    });
    await saveRecord('library_books', book.id, {
      ...book,
      availableCopies: Math.max(0, book.availableCopies - 1),
    });
    notify(`Issued "${book.title}"`, 'success');
  };

  const handleReturn = async (txId: string) => {
    const tx = bookTransactions.find((t) => t.id === txId);
    if (!tx) return;
    await saveRecord('book_transactions', tx.id, {
      ...tx,
      returnDate: new Date().toISOString().slice(0, 10),
      status: 'Returned',
    });
    const book = libraryBooks.find((b) => b.id === tx.bookId);
    if (book) {
      await saveRecord('library_books', book.id, {
        ...book,
        availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
      });
    }
    notify('Book returned', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleAddBook} className="af-card border border-[var(--af-border)] p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[var(--af-heading)] flex items-center gap-1.5">
            <Plus size={14} /> Register Library Book
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Book ID / Code" value={bookCode} onChange={(e) => setBookCode(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input placeholder="ISBN" value={isbn} onChange={(e) => setIsbn(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input required placeholder="Book Title" value={title} onChange={(e) => setTitle(e.target.value)} className="col-span-2 px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input required placeholder="Author" value={author} onChange={(e) => setAuthor(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input type="number" min={1} value={copies} onChange={(e) => setCopies(Number(e.target.value))} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
          </div>
          <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Add Book</button>
        </form>

        <form onSubmit={handleBorrow} className="af-card border border-[var(--af-border)] p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[var(--af-heading)] flex items-center gap-1.5">
            <BookOpen size={14} /> Issue / Borrow Book
          </h3>
          <select value={borrowBookId} onChange={(e) => setBorrowBookId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            {libraryBooks.map((b) => (
              <option key={b.id} value={b.id}>{b.title} ({b.availableCopies}/{b.totalCopies} avail)</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Borrower Name" value={borrowerName} onChange={(e) => setBorrowerName(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
          <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Issue Book</button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <div className="px-4 py-3 border-b border-[var(--af-border)] text-xs font-semibold">Book Catalog ({libraryBooks.length})</div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <tr><th className="py-2.5 px-3">Code</th><th className="py-2.5 px-3">Title &amp; Author</th><th className="py-2.5 px-3 text-right">Available</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {libraryBooks.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-3 font-mono">{b.bookCode}</td>
                  <td className="py-2.5 px-3"><div className="font-medium">{b.title}</div><div className="text-[11px] text-slate-500">{b.author}</div></td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{b.availableCopies} / {b.totalCopies}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <div className="px-4 py-3 border-b border-[var(--af-border)] text-xs font-semibold">Borrowing &amp; Overdue Records</div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <tr><th className="py-2.5 px-3">Book &amp; Borrower</th><th className="py-2.5 px-3">Due</th><th className="py-2.5 px-3">Status</th><th className="py-2.5 px-3 text-right">Return</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {bookTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-3"><div className="font-medium">{tx.bookTitle}</div><div className="text-[11px] text-slate-500">{tx.borrowerName}</div></td>
                  <td className="py-2.5 px-3 font-mono">{tx.dueDate}</td>
                  <td className="py-2.5 px-3" style={{ color: tx.status === 'Overdue' ? 'var(--af-error)' : undefined }}>{tx.status}</td>
                  <td className="py-2.5 px-3 text-right">
                    {tx.status !== 'Returned' && (
                      <button type="button" onClick={() => handleReturn(tx.id)} className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer" style={{ color: 'var(--af-link)' }}>
                        <RotateCcw size={12} /> Return
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
