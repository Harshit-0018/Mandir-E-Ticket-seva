import { describe, expect, it, vi } from "vitest";
import { BrevoEmailSender } from "./email-senders.js";

/** Not a real key (built at runtime so secret scanners do not flag the test). */
const FAKE_KEY = ["fake", "brevo", "key", "for", "tests"].join("-");

describe("Brevo email sender (HTTPS)", () => {
  it("sends the message with the sender's name and attaches inline images", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    const sender = new BrevoEmailSender(FAKE_KEY, "Mandir Darshan Seva <me@gmail.com>", fetchMock);
    await sender.send({
      to: "devotee@example.com",
      subject: "Booking confirmed",
      text: "Your booking is confirmed.",
      html: '<p>Show this:</p><p><img src="cid:pass-qr" alt="QR" width="240"></p>',
      attachments: [
        { filename: "pass-ABC.png", content: Buffer.from("png"), contentType: "image/png", cid: "pass-qr" },
      ],
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe(FAKE_KEY);
    const body = JSON.parse(String(init.body));
    expect(body.sender).toEqual({ name: "Mandir Darshan Seva", email: "me@gmail.com" });
    expect(body.to).toEqual([{ email: "devotee@example.com" }]);
    expect(body.htmlContent).not.toContain("cid:");
    expect(body.htmlContent).toContain("pass-ABC.png");
    expect(body.attachment).toEqual([
      { name: "pass-ABC.png", content: Buffer.from("png").toString("base64") },
    ]);
  });

  it("fails loudly (so the outbox retries) when Brevo refuses", async () => {
    const fetchMock = vi.fn(async () => new Response('{"message":"unauthorized"}', { status: 401 }));
    const sender = new BrevoEmailSender(FAKE_KEY, "me@gmail.com", fetchMock);
    await expect(sender.send({ to: "a@b.in", subject: "s", text: "t" })).rejects.toThrow(/401/);
  });
});
