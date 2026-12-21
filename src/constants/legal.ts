export interface LegalSection {
  heading: string;
  body: string;
}

export const LEGAL_EFFECTIVE_DATE = 'December 21, 2026';
export const SUPPORT_EMAIL = 'support@fajostech.com';
export const PRIVACY_POLICY_URL = 'https://sermon-voicenote.vercel.app/privacy.html';

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Overview',
    body: 'Sermon Voicenote ("the App"), developed by Fajostech / Femi Adeyemi (https://fajostech.com), respects your privacy. Your sermon notes, reflections, and recordings are stored locally on your device by default. This Privacy Policy explains what information is processed when you use transcription, optional sign-in, or subscriptions.',
  },
  {
    heading: '2. Audio, AI & Transcription Processing',
    body: 'Only after you grant explicit AI processing consent, when you tap Transcribe, Structure Notes, or Ask My Sermons, your audio recording, sermon notes/transcript, or study question is securely transmitted over HTTPS through our backend to our third-party AI provider (OpenAI) solely to generate your multilingual transcript, structured sermon notes, and study responses. We do not sell your content, we do not retain audio files on our servers after transcription finishes, and you may revoke AI processing consent anytime in Preferences.',
  },
  {
    heading: '3. Optional Account & Profile Cloud Sync',
    body: 'You can record notes and purchase subscriptions without creating an account. If you choose to sign in with your email, we use Firebase Authentication and Cloud Firestore to sync your user profile (display name, default church, language preferences, subscription plan, and remaining transcription minutes) across your devices.',
  },
  {
    heading: '4. Purchases & Billing',
    body: 'Subscriptions and credit packs on iOS and Android are processed by Apple App Store or Google Play. Web payments are processed securely by our payment partners. We never see or store your credit card number.',
  },
  {
    heading: '5. Data Retention & Account Deletion',
    body: `Local sermon notes can be deleted anytime inside the App. You can permanently delete your Firebase account and synced cloud profile directly inside the App (Account → Delete Account) or request deletion on the web at https://sermon-voicenote.vercel.app/delete-account.html. For support, email ${SUPPORT_EMAIL}.`,
  },
  {
    heading: '6. Contact',
    body: `If you have questions about this Privacy Policy, email Fajostech / Femi Adeyemi at ${SUPPORT_EMAIL} or visit https://fajostech.com.`,
  },
];

export const TERMS_OF_USE_SECTIONS: LegalSection[] = [
  {
    heading: '1. Acceptance of Terms',
    body: 'By downloading or using Sermon Voicenote, developed by Fajostech / Femi Adeyemi (https://fajostech.com), you agree to these Terms of Use. If you do not agree, please discontinue use of the App.',
  },
  {
    heading: '2. Subscriptions & Auto-Renewal',
    body: 'Sermon Voicenote offers auto-renewing subscriptions (such as Personal Pro Monthly, Personal Pro Yearly, and Church / Ministry) as well as non-expiring credit packs. Payment is charged to your App Store, Google Play, or web billing account at confirmation of purchase. Subscriptions automatically renew unless canceled at least 24 hours before the end of the current billing period. You can manage or cancel your subscription anytime in your device account settings.',
  },
  {
    heading: '3. Credit Packs & Usage Minutes',
    body: 'Monthly subscription minutes reset each billing cycle and do not roll over. Purchased pay-as-you-go credit pack minutes do not expire as long as your device or account remains active. You may restore eligible purchases anytime using the Restore Purchases button on the upgrade screen.',
  },
  {
    heading: '4. Acceptable Use & Recording Consent',
    body: 'You are responsible for ensuring you have permission to record or import audio in your venue or jurisdiction. You agree not to misuse or attempt to bypass transcription quotas or API safeguards.',
  },
  {
    heading: '5. AI-Generated Notes Disclaimer',
    body: 'Transcriptions, Bible verse detections, and summaries are generated automatically and may occasionally contain errors, especially in noisy rooms or complex multilingual phrasing. Always review Scripture references and quotes before publishing or teaching.',
  },
  {
    heading: '6. Contact & Support',
    body: `For billing help, purchase restoration issues, or legal inquiries, contact Fajostech / Femi Adeyemi at ${SUPPORT_EMAIL} or visit https://fajostech.com.`,
  },
];
