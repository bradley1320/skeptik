// The Resend SDK reports a rejected send in its return value instead of throwing. Awaiting it
// alone told the user "Verification email sent" for a send that never happened.
const mockSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn(() => ({ emails: { send: mockSend } })),
}));

process.env.RESEND_API_KEY = 're_test_not_a_real_key';
const { sendVerificationEmail, sendPasswordResetEmail } = require('./email');

beforeEach(() => mockSend.mockReset());

test.each([
  ['verification', sendVerificationEmail],
  ['password reset', sendPasswordResetEmail],
])('a rejected %s email is an error, not a silent success', async (_label, send) => {
  mockSend.mockResolvedValue({
    data: null,
    error: { name: 'rate_limit_exceeded', message: 'Too many requests', statusCode: 429 },
    headers: null,
  });
  await expect(send('someone@example.com', 'token')).rejects.toThrow(/rate_limit_exceeded/);
});

test('a delivered email resolves', async () => {
  mockSend.mockResolvedValue({ data: { id: 'email-1' }, error: null, headers: null });
  await expect(sendVerificationEmail('someone@example.com', 'token')).resolves.toBeUndefined();
});
