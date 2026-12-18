import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth, type User } from '../../../context/AuthContext';
import { useCustomers } from '../../../context/CustomersContext';
import { useLetters } from '../../../context/LettersContext';
import { useNavigation } from '../../../context/NavigationContext';
import { usePrint } from '../../../context/PrintContext';
import { useSettings } from '../../../context/SettingsContext';
import { useToast } from '../../../context/ToastContext';
import { bulkUpsert } from '../../../api/client';
import type { Customer, Letter } from '../../../types';
import type { LetterFormState } from '../types';
import {
  createDefaultLetterForm,
  resolveOrCreateCustomer,
  validateLetterForm,
} from '../utils/lettersHelpers';
import { localDateTimeISO } from '../../../utils/localDate';

/** Orchestrates letter editor form state, navigation create triggers, edit resolution, and CRUD saves. */
export function useLettersActions() {
  const { hasPermission, currentUser, users } = useAuth();
  const { letters, setLetters } = useLetters();
  const { generateIdAsync } = useSettings();
  const { setPrintData } = usePrint();
  const { customers, setCustomers } = useCustomers();
  const toast = useToast();
  const { activeTab, navParams, navSeq, updateNavParams } = useNavigation();

  const [isCreating, setIsCreating] = useState<boolean>(() => Boolean(navParams.lettersCreate));
  const [isSaving, setIsSaving] = useState(false);
  const [letterForm, setLetterForm] = useState<LetterFormState>(() =>
    createDefaultLetterForm(currentUser),
  );
  const [editingLetterId, setEditingLetterId] = useState<string | null>(null);

  const prevNavSeqRef = useRef(navSeq);
  useEffect(() => {
    if (navParams.lettersCreate) {
      setIsCreating(true);
      updateNavParams({ lettersCreate: undefined });
    }
    if (prevNavSeqRef.current !== navSeq) {
      prevNavSeqRef.current = navSeq;
      if (!navParams.lettersCreate) {
        setIsCreating(false);
      }
    }
  }, [navSeq, navParams.lettersCreate, updateNavParams]);

  // Auto-fill sender when currentUser becomes available if fields are blank
  useEffect(() => {
    if (!currentUser || editingLetterId) return;
    setLetterForm((prev) => {
      if (prev.senderName) return prev;
      return {
        ...prev,
        senderUserId: prev.senderUserId || currentUser.id,
        senderName: prev.senderName || currentUser.displayName || currentUser.username,
        senderTitle: prev.senderTitle || currentUser.jobTitle || 'المدير العام',
        senderSignature: prev.senderSignature || currentUser.signature || '',
        senderStamp: prev.senderStamp || currentUser.stamp || '',
      };
    });
  }, [currentUser, editingLetterId]);

  const resetLetterForm = useCallback(() => {
    setLetterForm(createDefaultLetterForm(currentUser));
    setEditingLetterId(null);
    setIsCreating(false);
  }, [currentUser]);

  const openNewLetterForm = useCallback(() => {
    setEditingLetterId(null);
    setLetterForm(createDefaultLetterForm(currentUser));
    setIsCreating(true);
  }, [currentUser]);

  const persistNewLetter = useCallback(
    async (effectiveCustId: string, effectiveCustName: string) => {
      const letterId = await generateIdAsync('letter', effectiveCustName, letterForm.subject);
      const newLetter: Letter = {
        id: letterId,
        date: localDateTimeISO(),
        ...letterForm,
        customerId: effectiveCustId,
        customerName: effectiveCustName,
        to: effectiveCustName,
        to_name: effectiveCustName,
        destination: effectiveCustName,
      };
      const saveRes = await bulkUpsert('letters', [newLetter]);
      if (!saveRes.success) {
        toast.error('فشل حفظ الرسالة على الخادم الرئيسي: ' + (saveRes.error || 'خطأ في الاتصال'));
        return;
      }
      setLetters([newLetter, ...letters]);
      resetLetterForm();
      setPrintData({ type: 'LETTER', data: newLetter });
    },
    [generateIdAsync, letterForm, letters, resetLetterForm, setLetters, setPrintData, toast],
  );

  const handleSave = useCallback(async () => {
    if (editingLetterId) {
      if (!hasPermission('invoices', 'edit')) {
        toast.error('ليس لديك صلاحية لتعديل الرسائل والمخاطبات.');
        return;
      }
    } else if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء رسائل جديدة.');
      return;
    }

    const validationError = validateLetterForm(letterForm);
    if (validationError) {
      toast.warning(validationError);
      return;
    }

    const {
      customerId: effectiveCustId,
      customerName: effectiveCustName,
      newCustomer,
    } = resolveOrCreateCustomer(customers, letterForm.customerId, letterForm.customerName);
    if (newCustomer) {
      setCustomers((prev) => [newCustomer, ...(prev || [])]);
    }

    setIsSaving(true);
    try {
      if (editingLetterId) {
        const prevLetter = letters.find((l) => l.id === editingLetterId);
        const savedLetter: Letter & { lastUpdated: string } = {
          ...(prevLetter || {}),
          date: prevLetter?.date || localDateTimeISO(),
          ...letterForm,
          id: editingLetterId,
          customerId: effectiveCustId,
          customerName: effectiveCustName,
          to: effectiveCustName,
          to_name: effectiveCustName,
          destination: effectiveCustName,
          lastUpdated: new Date().toISOString(),
        };
        const saveRes = await bulkUpsert('letters', [savedLetter]);
        if (!saveRes.success) {
          toast.error('فشل حفظ التعديلات على الخادم الرئيسي: ' + (saveRes.error || 'خطأ في الاتصال'));
          return;
        }
        setLetters(letters.map((l) => (l.id === editingLetterId ? savedLetter : l)));
        resetLetterForm();
        setPrintData({ type: 'LETTER', data: savedLetter });
      } else {
        await persistNewLetter(effectiveCustId, effectiveCustName);
      }
    } catch (err: unknown) {
      console.error('Error saving letter:', err);
      const msg = err instanceof Error ? err.message : undefined;
      toast.error('خطأ أثناء حفظ الرسالة: ' + (msg || 'تعذر الاتصال بالخادم الرئيسي'));
    } finally {
      setIsSaving(false);
    }
  }, [
    customers,
    editingLetterId,
    hasPermission,
    letterForm,
    letters,
    persistNewLetter,
    resetLetterForm,
    setCustomers,
    setLetters,
    setPrintData,
    toast,
  ]);

  const handleSaveAsNew = useCallback(async () => {
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء وحفظ رسائل جديدة.');
      return;
    }
    const validationError = validateLetterForm(letterForm);
    if (validationError) {
      toast.warning(validationError);
      return;
    }

    const {
      customerId: effectiveCustId,
      customerName: effectiveCustName,
      newCustomer,
    } = resolveOrCreateCustomer(customers, letterForm.customerId, letterForm.customerName);
    if (newCustomer) {
      setCustomers((prev) => [newCustomer, ...(prev || [])]);
    }

    setIsSaving(true);
    try {
      await persistNewLetter(effectiveCustId, effectiveCustName);
    } catch (err: unknown) {
      console.error('Error saving letter as new:', err);
      const msg = err instanceof Error ? err.message : undefined;
      toast.error('خطأ أثناء حفظ الرسالة: ' + (msg || 'تعذر الاتصال بالخادم الرئيسي'));
    } finally {
      setIsSaving(false);
    }
  }, [customers, hasPermission, letterForm, persistNewLetter, setCustomers, toast]);

  const handleEditLetter = useCallback(
    (letter: Letter) => {
      if (!hasPermission('invoices', 'edit')) {
        toast.error('ليس لديك صلاحية لتعديل الرسائل والمخاطبات.');
        return;
      }

      const matchingUser = users?.find(
        (u: User) =>
          (letter.senderUserId && u.id === letter.senderUserId) ||
          (letter.senderName && (u.displayName === letter.senderName || u.username === letter.senderName)),
      );

      const targetName = (letter.customerName || letter.to || letter.to_name || letter.destination || '').trim();
      let targetCustId = letter.customerId || '';

      const matchedCust = customers?.find(
        (c: Customer) =>
          (targetCustId && c.id === targetCustId) ||
          (targetName && c.name?.trim().toLowerCase() === targetName.toLowerCase()),
      );

      if (matchedCust) {
        targetCustId = matchedCust.id;
      } else if (targetName) {
        targetCustId = targetCustId || `C${Date.now()}`;
        const newCust: Customer = { id: targetCustId, name: targetName, phone: '', notes: '' };
        setCustomers((prev) => [newCust, ...(prev || [])]);
      }

      const finalSenderName =
        letter.senderName || matchingUser?.displayName || matchingUser?.username || currentUser?.displayName || currentUser?.username || '';
      const finalSenderTitle =
        letter.senderTitle || matchingUser?.jobTitle || currentUser?.jobTitle || 'المدير العام';
      const finalSenderSignature =
        letter.senderSignature || matchingUser?.signature || currentUser?.signature || '';
      const finalSenderStamp = letter.senderStamp || matchingUser?.stamp || currentUser?.stamp || '';
      const finalSenderUserId =
        letter.senderUserId ||
        matchingUser?.id ||
        (finalSenderName === (currentUser?.displayName || currentUser?.username) ? currentUser?.id : '') ||
        '';

      setLetterForm({
        subject: letter.subject || '',
        customerId: targetCustId,
        customerName: targetName || matchedCust?.name || '',
        senderUserId: finalSenderUserId,
        senderName: finalSenderName,
        senderTitle: finalSenderTitle,
        senderSignature: finalSenderSignature,
        senderStamp: finalSenderStamp,
        blocks: letter.blocks ? (JSON.parse(JSON.stringify(letter.blocks)) as LetterFormState['blocks']) : [],
      });
      setEditingLetterId(letter.id);
      setIsCreating(true);
    },
    [currentUser, customers, hasPermission, setCustomers, toast, users],
  );

  return {
    users: users || [],
    customers,
    activeTab,
    hasPermission,
    setPrintData,
    isCreating,
    setIsCreating,
    isSaving,
    setIsSaving,
    letterForm,
    setLetterForm,
    editingLetterId,
    resetLetterForm,
    openNewLetterForm,
    handleSave,
    handleSaveAsNew,
    handleEditLetter,
  };
}
