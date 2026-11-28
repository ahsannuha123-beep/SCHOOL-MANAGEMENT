import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Achievement, SCHOOL_ID, SchoolDocument, SchoolEvent } from '../types/school';
import { sanitizeId } from '../lib/exportUtils';

export const AchievementsModule: React.FC = () => {
  const { achievements, students, saveRecord, deleteRecord, notify } = useApp();
  const [filterCat, setFilterCat] = useState('All');
  const [studentName, setStudentName] = useState(students[0]?.fullName || '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Achievement['category']>('Academic');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 480 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setImageUrl(canvas.toDataURL('image/jpeg', 0.78));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !studentName.trim()) return;
    const stu = students.find((s) => s.fullName === studentName);
    const id = sanitizeId(`ach_${Date.now()}`);
    await saveRecord('achievements', id, {
      schoolId: SCHOOL_ID,
      studentId: stu?.id || '',
      studentName: studentName.trim(),
      className: stu?.className || '',
      title: title.trim(),
      category,
      date,
      description,
      imageUrl,
    });
    notify('Achievement added to gallery', 'success');
    setTitle('');
    setDescription('');
    setImageUrl('');
  };

  const filtered = achievements.filter((a) => filterCat === 'All' || a.category === filterCat);

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="af-card border border-[var(--af-border)] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
        <div>
          <label className="block font-medium mb-1">Student Name *</label>
          <input required list="stu-names" value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          <datalist id="stu-names">
            {students.map((s) => <option key={s.id} value={s.fullName} />)}
          </datalist>
        </div>
        <div>
          <label className="block font-medium mb-1">Achievement Title *</label>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Zonal Debate Winner" className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Category &amp; Date</label>
          <div className="flex gap-1.5">
            <select value={category} onChange={(e) => setCategory(e.target.value as Achievement['category'])} className="w-1/2 px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              <option>Academic</option><option>Sports</option><option>Arts</option><option>Competitions</option><option>Leadership</option><option>Other</option>
            </select>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-1/2 px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="px-3 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer truncate">
            {imageUrl ? 'Photo Attached' : 'Photo/Certificate'}
            <input type="file" accept="image/*" onChange={handleImage} className="hidden" />
          </label>
          <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer font-medium shrink-0" style={{ backgroundColor: 'var(--af-primary)' }}>
            Add
          </button>
        </div>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description of award..." className="sm:col-span-4 px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
      </form>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {['All', 'Academic', 'Sports', 'Arts', 'Competitions', 'Leadership', 'Other'].map((c) => (
          <button key={c} type="button" onClick={() => setFilterCat(c)} className={`px-3 py-1.5 rounded-lg border cursor-pointer ${filterCat === c ? 'text-white border-transparent' : 'border-[var(--af-border)]'}`} style={filterCat === c ? { backgroundColor: 'var(--af-primary)' } : undefined}>
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((a) => (
          <div key={a.id} className="af-card border border-[var(--af-border)] overflow-hidden flex flex-col">
            {a.imageUrl && <img src={a.imageUrl} alt={a.title} className="w-full h-40 object-cover" />}
            <div className="p-4 space-y-2 text-xs flex-1">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] text-slate-500">{a.category} · {a.date}</div>
                  <h4 className="text-sm font-semibold text-[var(--af-heading)] mt-0.5">{a.title}</h4>
                  <div className="font-medium mt-0.5">{a.studentName} {a.className ? `(${a.className})` : ''}</div>
                </div>
                <button type="button" onClick={() => deleteRecord('achievements', a.id)} className="text-red-500 p-1 cursor-pointer"><Trash2 size={13} /></button>
              </div>
              {a.description && <p className="text-slate-600 dark:text-slate-300">{a.description}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const EventsModule: React.FC = () => {
  const { schoolEvents, saveRecord, deleteRecord, notify } = useApp();
  const [view, setView] = useState<'month' | 'week' | 'list'>('month');
  const [monthStr, setMonthStr] = useState(new Date().toISOString().slice(0, 7));
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SchoolEvent['category']>('School Event');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('Main Auditorium');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await saveRecord('school_events', sanitizeId(`evt_${Date.now()}`), {
      schoolId: SCHOOL_ID,
      title: title.trim(),
      category,
      date,
      location,
    });
    notify('Event added to school calendar', 'success');
    setTitle('');
  };

  const monthDays = useMemo(() => {
    const [y, m] = monthStr.split('-').map(Number);
    const daysCount = new Date(y, m, 0).getDate();
    return Array.from({ length: daysCount }, (_, i) => `${monthStr}-${String(i + 1).padStart(2, '0')}`);
  }, [monthStr]);

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="af-card border border-[var(--af-border)] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
        <input required placeholder="Event Title" value={title} onChange={(e) => setTitle(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        <select value={category} onChange={(e) => setCategory(e.target.value as SchoolEvent['category'])} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
          <option>School Event</option><option>Examination</option><option>Holiday</option><option>Meeting</option><option>Sports</option><option>Announcement</option>
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer font-medium" style={{ backgroundColor: 'var(--af-primary)' }}>Add Event</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['month', 'week', 'list'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} className={`px-3 py-1.5 rounded-md capitalize cursor-pointer ${view === v ? 'bg-[var(--af-card-bg)] font-medium shadow-sm' : ''}`}>
              {v} View
            </button>
          ))}
        </div>
        <input type="month" value={monthStr} onChange={(e) => setMonthStr(e.target.value)} className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
      </div>

      {view === 'month' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-xs">
          {monthDays.map((d) => {
            const dayEvents = schoolEvents.filter((ev) => ev.date === d);
            return (
              <div key={d} className="af-card border border-[var(--af-border)] p-2 min-h-[84px]">
                <div className="font-mono text-[11px] text-slate-500 mb-1">{d.slice(8)}</div>
                <div className="space-y-1">
                  {dayEvents.map((ev) => (
                    <div key={ev.id} className="px-1.5 py-1 rounded text-[10px] text-white truncate" style={{ backgroundColor: 'var(--af-primary)' }} title={ev.title}>
                      {ev.title}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view !== 'month' && (
        <div className="af-card border border-[var(--af-border)] divide-y divide-[var(--af-border)] text-xs">
          {(view === 'week'
            ? schoolEvents.filter((e) => e.date >= new Date().toISOString().slice(0, 10)).slice(0, 7)
            : schoolEvents
          ).map((ev) => (
            <div key={ev.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold text-[var(--af-heading)]">{ev.title}</div>
                <div className="text-slate-500">{ev.category} · {ev.date} · {ev.location}</div>
              </div>
              <button type="button" onClick={() => deleteRecord('school_events', ev.id)} className="text-red-500 p-1 cursor-pointer"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const TransportModule: React.FC = () => {
  const { transportVehicles, transportRoutes, saveRecord, deleteRecord, notify } = useApp();
  const [regNo, setRegNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [capacity, setCapacity] = useState(32);

  const [routeName, setRouteName] = useState('');
  const [stopsStr, setStopsStr] = useState('');
  const [vehicleId, setVehicleId] = useState(transportVehicles[0]?.id || '');

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regNo.trim() || !driverName.trim()) return;
    await saveRecord('transport_vehicles', sanitizeId(`veh_${regNo}`), {
      schoolId: SCHOOL_ID,
      registrationNumber: regNo.trim().toUpperCase(),
      capacity: Number(capacity),
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      status: 'Active',
    });
    notify('Vehicle added', 'success');
    setRegNo(''); setDriverName(''); setDriverPhone('');
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeName.trim()) return;
    const v = transportVehicles.find((x) => x.id === vehicleId);
    await saveRecord('transport_routes', sanitizeId(`rte_${Date.now()}`), {
      schoolId: SCHOOL_ID,
      routeName: routeName.trim(),
      vehicleId: v?.id || '',
      vehicleReg: v?.registrationNumber || '',
      stops: stopsStr.split(',').map((s) => s.trim()).filter(Boolean),
      assignedStudents: [],
    });
    notify('Transport route added', 'success');
    setRouteName(''); setStopsStr('');
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleAddVehicle} className="af-card border border-[var(--af-border)] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--af-heading)]">Add Transport Vehicle</h3>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Registration No (e.g. CP-ND-4582)" value={regNo} onChange={(e) => setRegNo(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input type="number" placeholder="Capacity" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input required placeholder="Driver Name" value={driverName} onChange={(e) => setDriverName(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input required placeholder="Driver Contact" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
          <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Save Vehicle</button>
        </form>

        <form onSubmit={handleAddRoute} className="af-card border border-[var(--af-border)] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--af-heading)]">Add Transport Route</h3>
          <input required placeholder="Route Name" value={routeName} onChange={(e) => setRouteName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            <option value="">Assign Vehicle</option>
            {transportVehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} — {v.driverName}</option>)}
          </select>
          <input placeholder="Stops (comma-separated)" value={stopsStr} onChange={(e) => setStopsStr(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Save Route</button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="af-card border border-[var(--af-border)] divide-y divide-[var(--af-border)]">
          <div className="p-3 font-semibold text-[var(--af-heading)]">Vehicles ({transportVehicles.length})</div>
          {transportVehicles.map((v) => (
            <div key={v.id} className="p-3 flex justify-between items-center">
              <div><strong>{v.registrationNumber}</strong> · Driver: {v.driverName} ({v.driverPhone})</div>
              <button type="button" onClick={() => deleteRecord('transport_vehicles', v.id)} className="text-red-500 cursor-pointer"><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
        <div className="af-card border border-[var(--af-border)] divide-y divide-[var(--af-border)]">
          <div className="p-3 font-semibold text-[var(--af-heading)]">Routes ({transportRoutes.length})</div>
          {transportRoutes.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <div><strong>{r.routeName}</strong> ({r.vehicleReg || 'Unassigned'})<div className="text-slate-500">{(r.stops || []).join(' → ')}</div></div>
              <button type="button" onClick={() => deleteRecord('transport_routes', r.id)} className="text-red-500 cursor-pointer"><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DocumentsModule: React.FC = () => {
  const { documents, currentUser, saveRecord, deleteRecord, notify } = useApp();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SchoolDocument['category']>('School');
  const [accessLevel, setAccessLevel] = useState<SchoolDocument['accessLevel']>('Teachers');
  const [fileName, setFileName] = useState('');
  const [fileDataUrl, setFileDataUrl] = useState('');

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 250 * 1024) {
      notify('Document must be under 250KB for secure inline vault storage', 'error');
      return;
    }
    setFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => setFileDataUrl(String(reader.result));
    reader.readAsDataURL(f);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !fileName) return;
    await saveRecord('documents', sanitizeId(`doc_${Date.now()}`), {
      schoolId: SCHOOL_ID,
      title: title.trim(),
      category,
      fileName,
      accessLevel,
      fileDataUrl,
      uploadedBy: currentUser?.displayName || 'Staff',
      createdAt: new Date().toISOString(),
    });
    notify('Document stored securely', 'success');
    setTitle(''); setFileName(''); setFileDataUrl('');
  };

  return (
    <div className="space-y-5 text-xs">
      <form onSubmit={handleUpload} className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-end gap-3">
        <input required placeholder="Document Title" value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        <select value={category} onChange={(e) => setCategory(e.target.value as SchoolDocument['category'])} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
          <option>Student</option><option>Teacher</option><option>Staff</option><option>Certificate</option><option>Admission</option><option>School</option>
        </select>
        <select value={accessLevel} onChange={(e) => setAccessLevel(e.target.value as SchoolDocument['accessLevel'])} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
          <option>Teachers</option><option>Staff</option><option>Admins Only</option>
        </select>
        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer">
          <Upload size={13} />
          <span>{fileName || 'Select File (<250KB)'}</span>
          <input type="file" onChange={handleFile} className="hidden" />
        </label>
        <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>
          <Plus size={13} /> Store Document
        </button>
      </form>

      <div className="af-card border border-[var(--af-border)] overflow-x-auto">
        <table className="w-full text-left">
          <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
            <tr><th className="py-3 px-4">Title</th><th className="py-3 px-4">Category</th><th className="py-3 px-4">Access</th><th className="py-3 px-4">Uploaded By</th><th className="py-3 px-4 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--af-border)]">
            {documents.map((d) => (
              <tr key={d.id}>
                <td className="py-3 px-4 font-medium text-[var(--af-heading)]">{d.title}</td>
                <td className="py-3 px-4">{d.category}</td>
                <td className="py-3 px-4">{d.accessLevel}</td>
                <td className="py-3 px-4">{d.uploadedBy}</td>
                <td className="py-3 px-4 text-right">
                  {d.fileDataUrl && (
                    <a href={d.fileDataUrl} download={d.fileName} className="inline-flex items-center gap-1 mr-3 font-medium" style={{ color: 'var(--af-link)' }}>
                      <Download size={13} /> Download
                    </a>
                  )}
                  <button type="button" onClick={() => deleteRecord('documents', d.id)} className="text-red-500 cursor-pointer"><Trash2 size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
