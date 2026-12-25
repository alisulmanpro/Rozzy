import { parseOnPhone } from '@/domain/offline/phone';
import { phoneParser } from '@/data/parsers/sentenceParser';
import { prepareDirectVoiceBill } from '@/domain/voice/directBilling';
import { isRemoveLast, readBackLine, qtyToUrdu } from '@/domain/voice/readBack';
import {
  acceptParsedItems,
  handleVoiceReply,
  initialConversation,
  type AutomaticConversation,
} from '@/domain/voice/automaticConversation';

const collecting = (): AutomaticConversation => ({ ...initialConversation(), phase: 'collectingItems' });

describe('phone parser (Phase 1)', () => {
  test('a clear line is not flagged, so it can go straight into the bill', () => {
    const res = parseOnPhone('do kilo ata assi rupay kilo');
    expect(res.items).toHaveLength(1);
    expect(res.needs_review).toBe(false);
    const bill = prepareDirectVoiceBill(res.items);
    expect(bill.ok && bill.totalPaisa).toBe(16000);
  });

  test('Urdu script from the recognizer works too', () => {
    const res = parseOnPhone('دو کلو آٹا اسی روپے کلو');
    expect(res.items[0]?.product).not.toBe('unknown');
    expect(res.needs_review).toBe(false);
  });

  test('no product setup: a name outside the catalogue is billed by its spoken name', () => {
    const res = parseOnPhone('do kilo zafrani pattiyan sau rupay kilo');
    const bill = prepareDirectVoiceBill(res.items);
    expect(res.needs_review).toBe(false);
    expect(bill.ok && bill.items[0].productName).toBe('zafrani pattiyan');
    expect(bill.ok && bill.totalPaisa).toBe(20000);
  });

  test('a line without a price stays flagged', () => {
    const res = parseOnPhone('do kilo zafrani pattiyan');
    expect(res.needs_review).toBe(true);
  });

  test('phoneParser never needs the network', async () => {
    const res = await phoneParser.parse('aik kilo cheeni');
    expect(res.source).toBe('offline');
  });
});

describe('read-back and "galat"', () => {
  test('a read-back is short and says the money', () => {
    const bill = prepareDirectVoiceBill(parseOnPhone('do kilo ata assi rupay kilo').items);
    if (!bill.ok) throw new Error('bill failed');
    expect(readBackLine(bill.items, bill.totalPaisa)).toBe('دو کلو آٹا، ایک سو ساٹھ روپے');
  });

  test('half and one-and-a-half are spoken as words', () => {
    expect(qtyToUrdu(0.5)).toBe('آدھا');
    expect(qtyToUrdu(1.5)).toBe('ڈیڑھ');
    expect(qtyToUrdu(3)).toBe('تین');
    expect(qtyToUrdu(3.25)).toBe('3.25');
  });

  test.each(['galat', 'Galat hai!', 'hata do', 'غلط', 'ہٹا دو'])('%s removes the last line', (word) => {
    expect(isRemoveLast(word)).toBe(true);
  });

  test('ordinary item words are not "galat"', () => {
    expect(isRemoveLast('do kilo ata')).toBe(false);
  });

  function twoLines() {
    const a = acceptParsedItems(collecting(), parseOnPhone('do kilo ata assi rupay kilo').items);
    expect(a.message).toContain('ایک سو ساٹھ روپے');
    return acceptParsedItems(a.state, parseOnPhone('aik kilo cheeni sau rupay kilo').items);
  }

  test('"galat" takes the last spoken line back out, and only that line', () => {
    const both = twoLines();
    expect(both.state.items).toHaveLength(2);
    expect(both.state.totalPaisa).toBe(26000);

    const undone = handleVoiceReply(both.state, 'galat');
    expect(undone.action).toBe('speak');
    expect(undone.state.items).toHaveLength(1);
    expect(undone.state.totalPaisa).toBe(16000);
    expect(undone.state.phase).toBe('awaitingMore');

    const again = handleVoiceReply(undone.state, 'galat');
    expect(again.state.items).toHaveLength(0);
    expect(again.state.totalPaisa).toBe(0);
    expect(again.state.phase).toBe('collectingItems');
  });

  test('"galat" with nothing in the bill does nothing', () => {
    const res = handleVoiceReply(collecting(), 'galat');
    expect(res.state.items).toHaveLength(0);
    expect(res.message).toBeTruthy();
  });

  test('"galat" while the total is being confirmed goes back to adding items', () => {
    const both = twoLines();
    const confirming = handleVoiceReply(both.state, 'bas').state;
    expect(confirming.phase).toBe('awaitingConfirmation');
    const undone = handleVoiceReply(confirming, 'hata do');
    expect(undone.state.items).toHaveLength(1);
    expect(undone.state.phase).toBe('awaitingMore');
  });
});
