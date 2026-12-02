// Plain-language meanings for every status chip — shared by Badge's hover title
// and anywhere else in the UI that needs to explain what a status means.
export const STATUS_MEANING = {
  hot:       'Serious lead — reply today',
  warm:      'Engaged lead — needs a follow-up soon',
  cold:      'Unresponsive after repeated follow-ups',
  confirmed: 'Booking confirmed — date is locked in',
  verified:  'Payment checked against the bank record',
  pencil:    'Date is held for 3 days while the client confirms — released automatically if not confirmed',
  overdue:   'Payment is past its due date',
  rejected:  'Proof of payment was returned by the Operations Manager — see the note',
  pending:   'Awaiting the next step',
};
