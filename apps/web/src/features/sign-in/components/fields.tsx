import type { Messages } from "../messages";

export function CodeField({ messages }: { messages: Messages }) {
  return (
    <p>
      <label>
        {messages.code}{" "}
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </label>
    </p>
  );
}

export function PasswordField({ messages }: { messages: Messages }) {
  return (
    <p>
      <label>
        {messages.password}{" "}
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
    </p>
  );
}
