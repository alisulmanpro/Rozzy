import { Text, TextInput } from 'react-native';

import type { BillPaymentMethod } from '@/domain/records';
import { SegmentedControl } from '@/shared/ui';

import { useBillStyles } from './billStyles';

type Props = {
  paymentType: string;
  paidAmount: string;
  paymentMethod: BillPaymentMethod;
  paidPaisa: number;
  onType: (type: string) => void;
  onPaid: (text: string) => void;
  onMethod: (method: BillPaymentMethod) => void;
};

const METHOD_LABEL: Record<BillPaymentMethod, string> = { cash: 'Cash', bank: 'Bank', other: 'Other' };
const METHOD_FROM_LABEL: Record<string, BillPaymentMethod> = { Cash: 'cash', Bank: 'bank', Other: 'other' };

/** Cash / Partial / Udhaar, the amount received, and how it was paid. */
export default function PaymentSection(props: Props) {
  const shared = useBillStyles();

  const changeType = (value: string) => {
    props.onType(value);
    if (value === 'Cash') {
      props.onPaid('');
      props.onMethod('cash');
    } else {
      props.onPaid(value === 'Udhaar' ? '0' : '');
    }
  };

  return (
    <>
      <Text style={shared.sectionTitle} accessibilityRole="header">
        Payment
      </Text>
      <Text style={shared.label}>Payment type</Text>
      <SegmentedControl options={['Cash', 'Partial', 'Udhaar']} value={props.paymentType} onChange={changeType} />
      {props.paymentType !== 'Cash' ? (
        <>
          <Text style={shared.label}>Received amount (Rs)</Text>
          <TextInput
            value={props.paidAmount}
            onChangeText={props.onPaid}
            keyboardType="decimal-pad"
            placeholder="0"
            style={shared.input}
            accessibilityLabel="Received amount, rupay"
          />
        </>
      ) : null}
      {props.paidPaisa > 0 ? (
        <>
          <Text style={shared.label}>Payment method</Text>
          <SegmentedControl
            options={['Cash', 'Bank', 'Other']}
            value={METHOD_LABEL[props.paymentMethod]}
            onChange={(value) => props.onMethod(METHOD_FROM_LABEL[value] ?? 'other')}
          />
        </>
      ) : null}
    </>
  );
}
