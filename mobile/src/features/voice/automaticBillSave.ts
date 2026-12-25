import type { AppServices } from '@/data/services';
import type { BillRecord } from '@/domain/records';
import type { AutomaticConversation } from '@/domain/voice/automaticConversation';
import { useSessionStore } from '@/state/sessionStore';

export async function saveAutomaticBill(
  services: AppServices,
  conversation: AutomaticConversation,
  accountId: string,
  shopId: string,
  clientBillId: string,
  isActive: () => boolean,
): Promise<BillRecord> {
  if (
    conversation.phase !== 'saving' ||
    conversation.items.length === 0 ||
    !Number.isSafeInteger(conversation.totalPaisa) ||
    conversation.totalPaisa <= 0 ||
    !clientBillId.trim()
  ) {
    throw new Error('Invalid voice bill confirmation.');
  }

  const session = useSessionStore.getState();

  if (
    !isActive() ||
    !session.checked ||
    session.accountId !== accountId ||
    session.shop?.id !== shopId
  ) {
    throw new Error('The voice billing session has changed.');
  }

  return services.bills.create({
    items: conversation.items,
    customerId: null,
    discountPaisa: 0,
    paidPaisa: conversation.totalPaisa,
    paymentMethod: 'cash',
    clientBillId,
    voiceSession: {
      accountId,
      shopId,
    },
  });
}
