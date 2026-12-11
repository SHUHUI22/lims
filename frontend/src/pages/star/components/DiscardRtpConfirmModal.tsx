import { useTranslation } from 'react-i18next';
import ConfirmModal from '../../../components/ConfirmModal';

export type PendingRtpAnswerChange = {
   code: string;
   /** Label of the answer that created the plan, e.g. "No" or "Violation Observed". */
   from: string;
   /** Label of the new answer; null when the answer is being cleared. */
   to: string | null;
   /** The plan is verified and the server keeps it, so only the answer changes. */
   isVerified: boolean;
};

type Props = {
   pending: PendingRtpAnswerChange | null;
   loading?: boolean;
   onConfirm: () => void;
   onCancel: () => void;
};

/** Asks before an answer change or clear that discards (or, if verified, keeps) the item's Corrective Action Plan. */
export default function DiscardRtpConfirmModal({ pending, loading, onConfirm, onCancel }: Props) {
   const { t } = useTranslation();
   const params = { code: pending?.code, from: pending?.from, answer: pending?.to };

   // Pick the text set: keep the verified plan (change or clear) or discard the plan (change or clear)
   let keys = { title: 'star.rtp.confirm_discard_title', btn: 'star.rtp.confirm_discard_btn', desc: 'star.rtp.confirm_discard_desc' };
   if (pending?.isVerified) {
      keys = pending.to
         ? { title: 'star.rtp.confirm_change_verified_title', btn: 'star.rtp.confirm_change_verified_btn', desc: 'star.rtp.confirm_change_verified_desc' }
         : { title: 'star.rtp.confirm_clear_verified_title', btn: 'star.rtp.confirm_clear_verified_btn', desc: 'star.rtp.confirm_clear_verified_desc' };
   } else if (pending && !pending.to) {
      keys = { ...keys, desc: 'star.rtp.confirm_clear_discard_desc' };
   }

   return (
      <ConfirmModal
         open={Boolean(pending)}
         title={t(keys.title, params)}
         message={pending ? t(keys.desc, params) : ''}
         confirmLabel={t(keys.btn, params)}
         loading={loading}
         onConfirm={onConfirm}
         onCancel={onCancel}
      />
   );
}
