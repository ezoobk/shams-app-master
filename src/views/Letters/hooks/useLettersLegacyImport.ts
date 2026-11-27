import { useCallback, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useCustomers } from '../../../context/CustomersContext';
import { useLetters } from '../../../context/LettersContext';
import { useSettings } from '../../../context/SettingsContext';
import { useToast } from '../../../context/ToastContext';
import { bulkUpsert } from '../../../api/client';
import type { Letter } from '../../../types';
import type { LegacyLetterFormState } from '../types';
import {
  createDefaultLegacyLetterForm,
  resolveOrCreateCustomer,
  validateLegacyLetterForm,
} from '../utils/lettersHelpers';

/** Manages the legacy/external letter import dialog state and persistence. */
export function useLettersLegacyImport(setIsSaving: (saving: boolean) => void) {
  const { hasPermission, currentUser } = useAuth();
  const { letters, setLetters } = useLetters();
  const { generateIdAsync } = useSettings();
  const { customers, setCustomers } = useCustomers();
  const toast = useToast();

  const [showLegacyImport, setShowLegacyImport] = useState(false);
  const [legacyForm, setLegacyForm] = useState<LegacyLetterFormState>(createDefaultLegacyLetterForm);
  const [legacyAutoId, setLegacyAutoId] = useState(true);

  const handleSaveLegacy = useCallback(async () => {
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإدراج سجلات خارجية.');
      return;
    }
    const validationError = validateLegacyLetterForm(legacyForm, legacyAutoId);
    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const finalId = legacyAutoId
        ? await generateIdAsync('letter', legacyForm.customerName, legacyForm.subject)
        : legacyForm.id;

      const targetName = legacyForm.customerName.trim();
      const { customerId: custId, newCustomer } = resolveOrCreateCustomer(customers, '', targetName);
      if (newCustomer) {
        setCustomers((prev) => [newCustomer, ...(prev || [])]);
      }

      const newLetter: Letter = {
        id: finalId,
        date: new Date(legacyForm.date).toISOString(),
        customerName: targetName,
        to: targetName,
        to_name: targetName,
        destination: targetName,
        subject: legacyForm.subject,
        customerId: custId,
        senderUserId: currentUser?.id || '',
        senderName: currentUser?.displayName || currentUser?.username || '',
        senderTitle: currentUser?.jobTitle || 'المدير العام',
        senderSignature: currentUser?.signature || '',
        senderStamp: currentUser?.stamp || '',
        blocks: [],
      };
      const saveRes = await bulkUpsert('letters', [newLetter]);
      if (!saveRes.success) {
        toast.error(
          'فشل حفظ السجل الخارجي على الخادم الرئيسي: ' + (saveRes.error || 'خطأ في الاتصال'),
        );
        return;
      }
      setLetters([newLetter, ...letters]);
      setLegacyForm(createDefaultLegacyLetterForm());
      setShowLegacyImport(false);
      setLegacyAutoId(true);
      toast.success('تم إدراج السجل بنجاح.');
    } catch (err: unknown) {
      console.error('Error saving legacy letter:', err);
      const msg = err instanceof Error ? err.message : undefined;
      toast.error('خطأ أثناء إدراج السجل: ' + (msg || 'تعذر الاتصال بالخادم الرئيسي'));
    } finally {
      setIsSaving(false);
    }
  }, [
    currentUser,
    customers,
    generateIdAsync,
    hasPermission,
    legacyAutoId,
    legacyForm,
    letters,
    setCustomers,
    setIsSaving,
    setLetters,
    toast,
  ]);

  return {
    showLegacyImport,
    setShowLegacyImport,
    legacyForm,
    setLegacyForm,
    legacyAutoId,
    setLegacyAutoId,
    handleSaveLegacy,
  };
}
