import { useState, useRef, useEffect } from 'react';
import { useDrivers } from '../../context/DriversContext';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { Search, ChevronDown, Plus, Edit } from 'lucide-react';
import { Modal } from './Modal';
import { Button, IconButton } from './Button';
import { Field, Input } from './Field';
import type { Driver } from '../../types';

/** `onChange` also receives the driver record, so callers never look up a just-created driver in a stale list. */
export const DriverSelect = ({
  value,
  onChange,
  direction = 'down',
}: {
  value?: string;
  onChange: (id: string, driver?: Driver) => void;
  direction?: 'up' | 'down';
}) => {
  const { drivers, setDrivers } = useDrivers();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('drivers', 'create');
  const canEdit = hasPermission('drivers', 'edit');
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [newDriverData, setNewDriverData] = useState({ name: '', truckNumber: '', trailerNumber: '', license: '' });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Stop the key here when it closed something, so a surrounding modal stays open.
        if (editingDriverId) {
          setEditingDriverId(null);
          e.stopPropagation();
        } else if (isOpen) {
          setIsOpen(false);
          e.stopPropagation();
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, editingDriverId]);

  const selectedDriver = drivers.find((d) => d.id === value);
  const filteredDrivers = drivers.filter(
    (d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      (d.truckNumber && d.truckNumber.toLowerCase().includes(search.toLowerCase())),
  );

  const handleQuickCreate = () => {
    if (!canCreate) {
      toast.error('ليس لديك صلاحية لإضافة سائق جديد');
      return;
    }
    setNewDriverData({ name: search, truckNumber: '', trailerNumber: '', license: '' });
    setEditingDriverId('new');
  };

  const handleEditDriver = (d: Driver) => {
    setNewDriverData({
      name: d.name || '',
      truckNumber: d.truckNumber || '',
      trailerNumber: d.trailerNumber || '',
      license: d.license || '',
    });
    setEditingDriverId(d.id);
  };

  const confirmSave = () => {
    if (!newDriverData.name || !newDriverData.truckNumber) {
      toast.warning('الرجاء إدخال اسم السائق ورقم المركبة');
      return;
    }

    const sameText = (a?: string, b?: string) =>
      (a || '').replace(/\s+/g, ' ').trim().toLowerCase() === (b || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (editingDriverId === 'new') {
      // Same driver and vehicle already registered: select it instead of creating a duplicate.
      const existing = drivers.find(
        (d) => sameText(d.name, newDriverData.name) && sameText(d.truckNumber, newDriverData.truckNumber),
      );
      if (existing) {
        toast.info(`السائق «${existing.name}» بنفس المركبة مسجل مسبقاً، تم اختياره.`);
        onChange(existing.id, existing);
      } else {
        const newDriver: Driver = { id: `D${Date.now()}`, ...newDriverData };
        setDrivers([newDriver, ...drivers]);
        onChange(newDriver.id, newDriver);
      }
    } else if (editingDriverId) {
      const current = drivers.find((d) => d.id === editingDriverId);
      const updated = current ? { ...current, ...newDriverData } : undefined;
      setDrivers(drivers.map((d) => (d.id === editingDriverId ? { ...d, ...newDriverData } : d)));
      onChange(editingDriverId, updated);
    }
    setIsOpen(false);
    setEditingDriverId(null);
    setSearch('');
  };

  const tag = (label: string, text: string) => (
    <span className="bg-surface-muted px-2 py-0.5 rounded text-ink-muted text-xs">
      {label}: <bdi className="font-mono font-bold text-ink">{text}</bdi>
    </span>
  );
  const driverField = (key: keyof typeof newDriverData, label: string, required = false, autoFocus = false) => (
    <Field label={label} required={required}>
      {({ id }) => (
        <Input
          id={id}
          type="text"
          data-autofocus={autoFocus || undefined}
          value={newDriverData[key]}
          onChange={(e) => setNewDriverData({ ...newDriverData, [key]: e.target.value })}
        />
      )}
    </Field>
  );

  return (
    <div className={`relative w-full ${isOpen ? 'z-40' : 'z-10'}`} ref={wrapperRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="w-full min-h-10 px-3 border border-border-strong rounded-control text-sm bg-surface-card hover:bg-surface-muted cursor-pointer flex justify-between items-center gap-2 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className={selectedDriver ? 'text-ink font-medium truncate' : 'text-ink-muted truncate'}>
          {selectedDriver
            ? `${selectedDriver.name} ${selectedDriver.truckNumber ? `(${selectedDriver.truckNumber})` : ''}`
            : '-- اختر السائق أو اكتب لإضافة جديد --'}
        </span>
        <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
      </button>

      {isOpen && !editingDriverId && (
        <div
          className={`absolute z-50 right-0 w-full min-w-full sm:min-w-[360px] max-w-full sm:max-w-md bg-surface-card border border-border-subtle rounded-card shadow-overlay overflow-hidden animate-in fade-in zoom-in-95 duration-100 ${direction === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'}`}
        >
          <div className="p-2.5 border-b border-border-subtle bg-surface-muted flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-muted absolute right-2.5 top-2.5" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                aria-label="ابحث عن سائق"
                placeholder="ابحث بالاسم أو رقم المركبة..."
                className="w-full pe-2 ps-8 py-2 border border-border-strong rounded-control text-sm bg-surface-card text-ink outline-none focus:border-brand-primary"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {canCreate && (
              <Button size="sm" variant="soft" icon={Plus} onClick={handleQuickCreate}>
                جديد
              </Button>
            )}
          </div>
          <ul className="max-h-60 overflow-y-auto divide-y divide-border-subtle" role="listbox" aria-label="السائقون">
            {filteredDrivers.length > 0 ? (
              filteredDrivers.map((d) => (
                <li
                  key={d.id}
                  role="presentation"
                  className={`flex items-start gap-2 group transition-colors hover:bg-surface-muted ${value === d.id ? 'bg-brand-soft' : ''}`}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={value === d.id}
                    className="min-w-0 flex-1 p-3 text-start focus-visible:outline-none focus-visible:bg-surface-muted"
                    onClick={() => {
                      onChange(d.id, d);
                      setIsOpen(false);
                      setSearch('');
                    }}
                  >
                    <span className={`block font-bold text-sm ${value === d.id ? 'text-brand-ink' : 'text-ink'}`}>
                      {d.name}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {d.truckNumber && tag('مركبة', d.truckNumber)}
                      {d.trailerNumber && tag('مقطورة', d.trailerNumber)}
                      {d.license && tag('رخصة', d.license)}
                    </span>
                  </button>
                  {canEdit && (
                    <IconButton
                      icon={Edit}
                      label={`تعديل بيانات السائق ${d.name}`}
                      title="تعديل بيانات السائق"
                      size="sm"
                      variant="ghost"
                      className="m-2 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                      onClick={() => handleEditDriver(d)}
                    />
                  )}
                </li>
              ))
            ) : search.trim() !== '' && canCreate ? (
              <li role="presentation">
                <button
                  type="button"
                  className="w-full px-4 py-3 cursor-pointer hover:bg-success-soft text-success-ink flex items-center gap-2 font-semibold text-sm text-start focus-visible:outline-none focus-visible:bg-success-soft"
                  onClick={handleQuickCreate}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" /> إضافة "{search}" كسائق جديد
                </button>
              </li>
            ) : (
              <li role="presentation" className="p-4 text-center text-sm text-ink-muted">
                لا يوجد سائقين مسجلين.
              </li>
            )}
          </ul>
        </div>
      )}

      <Modal
        isOpen={Boolean(editingDriverId)}
        onClose={() => setEditingDriverId(null)}
        size="md"
        title={editingDriverId === 'new' ? 'إضافة سائق جديد' : 'تعديل بيانات السائق'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingDriverId(null)}>
              إلغاء
            </Button>
            <Button onClick={confirmSave}>حفظ</Button>
          </>
        }
      >
        <div className="space-y-4">
          {driverField('name', 'اسم السائق / الناقل', true, true)}
          {driverField('truckNumber', 'رقم المركبة / اللوحة', true)}
          {driverField('trailerNumber', 'لوحة المقطورة المسحوبة (إن وجدت)')}
          {driverField('license', 'رقم الرخصة (اختياري)')}
        </div>
      </Modal>
    </div>
  );
};
