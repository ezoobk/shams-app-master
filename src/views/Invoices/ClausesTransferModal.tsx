import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, ArrowRight, ArrowLeft, Check, Edit2, MoveUp, MoveDown, Search, ListPlus } from 'lucide-react';
import { useConfirm } from '../../context/ConfirmContext';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';

interface ClausesTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  currentText: string;
  onSave: (newText: string) => void;
  savedLibrary: string[];
  onUpdateLibrary: (newLibrary: string[]) => void;
  defaultSuggestions?: string[];
}

export const ClausesTransferModal: React.FC<ClausesTransferModalProps> = ({
  isOpen,
  onClose,
  title,
  currentText,
  onSave,
  savedLibrary,
  onUpdateLibrary,
  defaultSuggestions = [],
}) => {
  const confirm = useConfirm();
  // Parse lines from current multiline text
  const parseLines = (text: string) => {
    if (!text) return [];
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  };

  const [included, setIncluded] = useState<string[]>([]);
  const [library, setLibrary] = useState<string[]>([]);
  const [activeTabMobile, setActiveTabMobile] = useState<'included' | 'available'>('available');
  const [searchTerm, setSearchTerm] = useState('');
  const [newLibraryItemText, setNewLibraryItemText] = useState('');
  const [newDirectItemText, setNewDirectItemText] = useState('');
  const [editingLibraryIndex, setEditingLibraryIndex] = useState<number | null>(null);
  const [editingLibraryText, setEditingLibraryText] = useState('');
  const [editingIncludedIndex, setEditingIncludedIndex] = useState<number | null>(null);
  const [editingIncludedText, setEditingIncludedText] = useState('');
  const [isRawMode, setIsRawMode] = useState(false);
  const [rawText, setRawText] = useState('');

  // Sync state on open
  useEffect(() => {
    if (isOpen) {
      const parsed = parseLines(currentText);
      setIncluded(parsed);
      setRawText(currentText || '');

      // Ensure library has items, fallback to default suggestions if empty
      let initialLib =
        Array.isArray(savedLibrary) && savedLibrary.length > 0 ? [...savedLibrary] : [...defaultSuggestions];

      // Remove empty strings
      initialLib = initialLib.map((i) => i.trim()).filter(Boolean);
      setLibrary(initialLib);
      setSearchTerm('');
      setNewLibraryItemText('');
      setNewDirectItemText('');
      setEditingLibraryIndex(null);
      setEditingIncludedIndex(null);
      setIsRawMode(false);
      setActiveTabMobile(parsed.length > 0 ? 'included' : 'available');
    }
  }, [isOpen, currentText]);

  if (!isOpen) return null;

  // Items in library that are NOT in included
  const availableItems = library.filter((item) => !included.includes(item));
  const filteredAvailable = availableItems.filter((item) => item.toLowerCase().includes(searchTerm.toLowerCase()));

  // Transfer item from Available -> Included
  const handleIncludeItem = (itemText: string) => {
    if (!included.includes(itemText)) {
      setIncluded([...included, itemText]);
    }
  };

  // Transfer item from Included -> Available (Exclude from invoice)
  const handleExcludeItem = (index: number) => {
    const itemToExclude = included[index];
    const newIncluded = [...included];
    newIncluded.splice(index, 1);
    setIncluded(newIncluded);

    // If item was not in library, keep it available by adding to library optionally
    if (!library.includes(itemToExclude)) {
      const updatedLib = [...library, itemToExclude];
      setLibrary(updatedLib);
      onUpdateLibrary(updatedLib);
    }
  };

  // Reorder items in Included
  const handleMoveIncluded = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === included.length - 1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const newItems = [...included];
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    setIncluded(newItems);
  };

  // Add new item to Library
  const handleAddNewLibraryItem = () => {
    const text = newLibraryItemText.trim();
    if (!text) return;
    if (!library.includes(text)) {
      const updatedLib = [...library, text];
      setLibrary(updatedLib);
      onUpdateLibrary(updatedLib);
    }
    setNewLibraryItemText('');
  };

  // Add new item directly into Included
  const handleAddDirectIncludedItem = () => {
    const text = newDirectItemText.trim();
    if (!text) return;
    setIncluded([...included, text]);
    // Also save into library so it is available for future use
    if (!library.includes(text)) {
      const updatedLib = [...library, text];
      setLibrary(updatedLib);
      onUpdateLibrary(updatedLib);
    }
    setNewDirectItemText('');
  };

  // Delete item permanently from Library
  const handleDeleteFromLibrary = async (itemText: string) => {
    const ok = await confirm({
      title: 'حذف من القائمة المحفوظة',
      message: 'هل أنت متأكد من حذف هذا النموذج من القائمة المحفوظة؟',
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (ok) {
      const updatedLib = library.filter((i) => i !== itemText);
      setLibrary(updatedLib);
      onUpdateLibrary(updatedLib);
    }
  };

  // Save edit of library item
  const handleSaveLibraryEdit = (indexInLib: number) => {
    const updatedText = editingLibraryText.trim();
    if (!updatedText) return;
    const oldText = library[indexInLib];
    const updatedLib = [...library];
    updatedLib[indexInLib] = updatedText;
    setLibrary(updatedLib);
    onUpdateLibrary(updatedLib);

    // Also update in included if present
    if (included.includes(oldText)) {
      setIncluded(included.map((i) => (i === oldText ? updatedText : i)));
    }
    setEditingLibraryIndex(null);
    setEditingLibraryText('');
  };

  // Save edit of included item
  const handleSaveIncludedEdit = (index: number) => {
    const updatedText = editingIncludedText.trim();
    if (!updatedText) return;
    const updatedIncluded = [...included];
    updatedIncluded[index] = updatedText;
    setIncluded(updatedIncluded);
    setEditingIncludedIndex(null);
    setEditingIncludedText('');
  };

  // Apply and save
  const handleConfirmSave = () => {
    if (isRawMode) {
      onSave(rawText);
    } else {
      onSave(included.join('\n'));
    }
    onClose();
  };

  const tabBtn = (active: boolean) =>
    `flex-1 min-h-9 text-sm font-medium rounded-control transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-brand-primary ${
      active ? 'bg-surface-card text-ink shadow-card' : 'text-ink-muted hover:text-ink'
    }`;

  const editRow = (value: string, onChange: (v: string) => void, onSave: () => void, onCancel: () => void) => (
    <div className="flex gap-1.5 items-center">
      <Input
        type="text"
        aria-label="نص السطر"
        className="flex-1 text-sm"
        value={value}
        autoFocus
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSave();
        }}
      />
      <IconButton icon={Check} label="حفظ" onClick={onSave} className="text-success-ink hover:bg-success-soft" />
      <IconButton icon={X} label="إلغاء" onClick={onCancel} />
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2">
          <ListPlus className="w-5 h-5 text-brand-primary" aria-hidden="true" />
          {title}
        </span>
      }
      description="اختر البنود من النماذج لنقلها إلى الفاتورة، أو أضف بنوداً جديدة وعدّلها بكل سهولة."
      footer={
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 w-full">
          <div className="text-xs text-ink-muted">
            عدد البنود التي ستظهر في الفاتورة:{' '}
            <span className="font-bold text-ink tabular-nums">
              {isRawMode ? parseLines(rawText).length : included.length}
            </span>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} className="flex-1 sm:flex-none">
              إلغاء
            </Button>
            <Button icon={Check} onClick={handleConfirmSave} className="flex-1 sm:flex-none">
              تطبيق على الفاتورة
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex justify-end mb-3">
        <Button variant="ghost" size="sm" aria-pressed={isRawMode} onClick={() => setIsRawMode(!isRawMode)}>
          {isRawMode ? 'العودة لنظام الأعمدة' : 'محرر النص الحر'}
        </Button>
      </div>

      {isRawMode ? (
        <Field label="تحرير النص بالكامل مباشرة" hint="كل سطر يمثل بنداً منفصلاً">
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              className="h-80 text-sm"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="اكتب كل سطر أو شرط في سطر مستقل..."
            />
          )}
        </Field>
      ) : (
        <>
          <div
            className="flex md:hidden bg-surface-muted p-1 rounded-control mb-3 gap-1"
            role="group"
            aria-label="القائمة المعروضة"
          >
            <button
              type="button"
              aria-pressed={activeTabMobile === 'included'}
              onClick={() => setActiveTabMobile('included')}
              className={tabBtn(activeTabMobile === 'included')}
            >
              المدرج <span className="tabular-nums text-xs text-ink-muted">({included.length})</span>
            </button>
            <button
              type="button"
              aria-pressed={activeTabMobile === 'available'}
              onClick={() => setActiveTabMobile('available')}
              className={tabBtn(activeTabMobile === 'available')}
            >
              النماذج المتاحة <span className="tabular-nums text-xs text-ink-muted">({availableItems.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section
              aria-label="النماذج غير المدرجة"
              className={`flex-col border border-border-subtle rounded-card overflow-hidden ${
                activeTabMobile === 'available' ? 'flex' : 'hidden md:flex'
              }`}
            >
              <div className="px-3 py-2 bg-surface-muted border-b border-border-subtle flex justify-between items-center gap-2">
                <h3 className="font-bold text-ink text-sm flex items-center gap-2">
                  غير مدرج (النماذج المتاحة)
                  <Badge tone="neutral">
                    <span className="tabular-nums">{availableItems.length}</span>
                  </Badge>
                </h3>
                {included.length > 0 && availableItems.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-brand-ink"
                    onClick={() => setIncluded([...included, ...availableItems])}
                  >
                    إدراج الكل
                  </Button>
                )}
              </div>

              <div className="p-2.5 border-b border-border-subtle space-y-2">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label="بحث في النماذج"
                    className="ps-9 text-sm"
                    placeholder="بحث في النماذج..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="flex gap-1.5">
                  <Input
                    type="text"
                    aria-label="نموذج جديد"
                    className="flex-1 text-sm"
                    placeholder="كتابة نموذج جديد لحفظه..."
                    value={newLibraryItemText}
                    onChange={(e) => setNewLibraryItemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddNewLibraryItem();
                    }}
                  />
                  <Button variant="secondary" icon={Plus} onClick={handleAddNewLibraryItem}>
                    حفظ
                  </Button>
                </div>
              </div>

              <ul className="md:h-[45vh] max-h-[50vh] overflow-y-auto p-2.5 space-y-2">
                {filteredAvailable.length === 0 ? (
                  <li className="p-6 text-center text-ink-muted text-xs">
                    {searchTerm
                      ? 'لا توجد نتائج مطابقة للبحث'
                      : 'جميع النماذج مدرجة بالفعل في الفاتورة أو القائمة فارغة.'}
                  </li>
                ) : (
                  filteredAvailable.map((item, idx) => {
                    const libIdx = library.indexOf(item);
                    const isEditing = editingLibraryIndex === libIdx;
                    return (
                      <li
                        key={`avail-${idx}`}
                        className="bg-surface-card border border-border-subtle rounded-control p-2.5 flex flex-col gap-2"
                      >
                        {isEditing ? (
                          editRow(
                            editingLibraryText,
                            setEditingLibraryText,
                            () => handleSaveLibraryEdit(libIdx),
                            () => setEditingLibraryIndex(null),
                          )
                        ) : (
                          <div className="flex justify-between items-start gap-2">
                            <p className="text-sm text-ink leading-relaxed flex-1">{item}</p>
                            <div className="flex items-center shrink-0 -my-1">
                              <IconButton
                                icon={Edit2}
                                label="تعديل النموذج"
                                size="sm"
                                onClick={() => {
                                  setEditingLibraryIndex(libIdx);
                                  setEditingLibraryText(item);
                                }}
                              />
                              <IconButton
                                icon={Trash2}
                                label="حذف النموذج"
                                size="sm"
                                className="hover:text-danger-ink hover:bg-danger-soft"
                                onClick={() => handleDeleteFromLibrary(item)}
                              />
                            </div>
                          </div>
                        )}
                        <Button
                          variant="soft"
                          size="sm"
                          fullWidth
                          iconEnd={ArrowLeft}
                          onClick={() => handleIncludeItem(item)}
                        >
                          إدراج للفاتورة
                        </Button>
                      </li>
                    );
                  })
                )}
              </ul>
            </section>

            <section
              aria-label="المدرج في الفاتورة"
              className={`flex-col border border-brand-soft-strong rounded-card overflow-hidden ${
                activeTabMobile === 'included' ? 'flex' : 'hidden md:flex'
              }`}
            >
              <div className="px-3 py-2 bg-brand-soft border-b border-brand-soft-strong flex justify-between items-center gap-2">
                <h3 className="font-bold text-ink text-sm flex items-center gap-2">
                  المدرج في الفاتورة الحالية
                  <Badge tone="brand">
                    <span className="tabular-nums">{included.length}</span>
                  </Badge>
                </h3>
                {included.length > 0 && (
                  <Button variant="ghost" size="sm" className="text-danger-ink" onClick={() => setIncluded([])}>
                    استبعاد الكل
                  </Button>
                )}
              </div>

              <div className="p-2.5 border-b border-border-subtle flex gap-1.5">
                <Input
                  type="text"
                  aria-label="شرط مخصص"
                  className="flex-1 text-sm"
                  placeholder="إضافة شرط مخصص لهذه الفاتورة..."
                  value={newDirectItemText}
                  onChange={(e) => setNewDirectItemText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddDirectIncludedItem();
                  }}
                />
                <Button icon={Plus} onClick={handleAddDirectIncludedItem}>
                  إضافة
                </Button>
              </div>

              <ol className="md:h-[45vh] max-h-[50vh] overflow-y-auto p-2.5 space-y-2">
                {included.length === 0 ? (
                  <li className="p-6 text-center text-ink-muted text-xs">
                    لم يتم إدراج أي سطور بعد. اختر من قائمة «غير مدرج» لإدراج النماذج بنقرة واحدة.
                  </li>
                ) : (
                  included.map((item, idx) => {
                    const isEditing = editingIncludedIndex === idx;
                    return (
                      <li
                        key={`incl-${idx}`}
                        className="bg-surface-card border border-border-subtle rounded-control p-2.5 flex flex-col gap-2"
                      >
                        {isEditing ? (
                          editRow(
                            editingIncludedText,
                            setEditingIncludedText,
                            () => handleSaveIncludedEdit(idx),
                            () => setEditingIncludedIndex(null),
                          )
                        ) : (
                          <div className="flex items-start gap-2">
                            <span className="w-6 h-6 rounded-full bg-brand-soft text-brand-ink font-semibold text-xs flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            <p className="text-sm text-ink leading-relaxed flex-1">{item}</p>
                            <div className="flex items-center shrink-0 -my-1">
                              <IconButton
                                icon={MoveUp}
                                label="تحريك لأعلى"
                                size="sm"
                                disabled={idx === 0}
                                onClick={() => handleMoveIncluded(idx, 'up')}
                              />
                              <IconButton
                                icon={MoveDown}
                                label="تحريك لأسفل"
                                size="sm"
                                disabled={idx === included.length - 1}
                                onClick={() => handleMoveIncluded(idx, 'down')}
                              />
                              <IconButton
                                icon={Edit2}
                                label="تعديل هذا السطر"
                                size="sm"
                                onClick={() => {
                                  setEditingIncludedIndex(idx);
                                  setEditingIncludedText(item);
                                }}
                              />
                            </div>
                          </div>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          fullWidth
                          iconEnd={ArrowRight}
                          className="text-danger-ink hover:bg-danger-soft"
                          onClick={() => handleExcludeItem(idx)}
                        >
                          استبعاد من الفاتورة
                        </Button>
                      </li>
                    );
                  })
                )}
              </ol>
            </section>
          </div>
        </>
      )}
    </Modal>
  );
};
