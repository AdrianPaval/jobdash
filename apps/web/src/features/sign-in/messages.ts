/** Plain texts for now. They move to the i18n messages with the app shell (issue 1.1). */
const en = {
  signIn: "Sign in",
  signOut: "Sign out",
  email: "Email",
  password: "Password",
  continue: "Continue",
  code: "6-digit code",
  codeHelp: "Enter the code your authenticator app shows for this account.",
  backupCode: "Backup code",
  useBackupCode: "Use a backup code",
  useApp: "Use the authenticator app",
  setUpTitle: "Set up two-factor authentication",
  setUpIntro: "This account needs a second step at every sign-in. Enter your password to start.",
  addKey: "In your authenticator app, add an account with this key:",
  openApp: "Or open it in an app on this device",
  saveCodes:
    "Save these backup codes somewhere safe. Each one works once, if you lose your authenticator. They aren't shown again.",
  codesSaved: "I've saved the backup codes",
  finish: "Finish",
  wrongPassword: "Invalid email or password.",
  wrongCode: "That code isn't valid. Try the current one, or start again.",
  tooMany: "Too many attempts. Wait a few minutes, then try again.",
  failed: "Something went wrong. Try again.",
  signedInAs: "Signed in as",
  jobsLater: "Your jobs will appear here.",
};

export type Messages = typeof en;

const it: Messages = {
  signIn: "Accedi",
  signOut: "Esci",
  email: "Email",
  password: "Password",
  continue: "Continua",
  code: "Codice di 6 cifre",
  codeHelp: "Inserisci il codice che l’app di autenticazione mostra per questo account.",
  backupCode: "Codice di riserva",
  useBackupCode: "Usa un codice di riserva",
  useApp: "Usa l’app di autenticazione",
  setUpTitle: "Configura l’autenticazione a due fattori",
  setUpIntro:
    "Questo account richiede un secondo passaggio a ogni accesso. Inserisci la password per iniziare.",
  addKey: "Nella tua app di autenticazione, aggiungi un account con questa chiave:",
  openApp: "Oppure aprila in un’app su questo dispositivo",
  saveCodes:
    "Salva questi codici di riserva in un posto sicuro. Ognuno funziona una volta, se perdi l’app di autenticazione. Non verranno più mostrati.",
  codesSaved: "Ho salvato i codici di riserva",
  finish: "Fine",
  wrongPassword: "Email o password non valide.",
  wrongCode: "Codice non valido. Prova con quello attuale o ricomincia.",
  tooMany: "Troppi tentativi. Aspetta qualche minuto e riprova.",
  failed: "Qualcosa è andato storto. Riprova.",
  signedInAs: "Accesso effettuato come",
  jobsLater: "I tuoi annunci appariranno qui.",
};

export const signInMessages = { en, it };
