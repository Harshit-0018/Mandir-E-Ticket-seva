import { Body, Controller, Get, HttpCode, Inject, Post, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  GoogleMobileExchange,
  GoogleMobileFinishQuery,
  GoogleMobileStartQuery,
  GoogleMobileToken,
  SignInOptions,
} from "@mds/contracts";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, Response } from "express";
import { AppException } from "../../../common/app-exception.js";
import { Public } from "../../../common/auth/decorators.js";
import { ENV } from "../../../config/config.module.js";
import { authBaseUrl, type Env, googleSignInEnabled } from "../../../config/env.js";
import { AUTH, type Auth } from "../application/auth.js";
import { GoogleMobileService, MOBILE_RETURN_URL } from "../application/google-mobile.service.js";

/**
 * Sign-in options and the app's Google flow (ADR-045). The website uses Better Auth's own
 * `POST /v1/auth/sign-in/social` directly; these routes add what the app needs.
 */
@ApiTags("identity")
@Controller("sign-in")
export class SignInController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(GoogleMobileService) private readonly mobile: GoogleMobileService,
  ) {}

  @Get("options")
  @Public()
  @ApiOperation({ summary: "Which sign-in methods are available (Google only when configured)" })
  @ApiResponse({ status: 200, standardSchema: SignInOptions })
  options(): SignInOptions {
    const google = googleSignInEnabled(this.env);
    return {
      google,
      googleMobileStartUrl: google ? `${authBaseUrl(this.env)}/v1/sign-in/google/mobile` : null,
    };
  }

  /** Opened in the phone's browser: starts Google sign-in and comes back to `finish`. */
  @Get("google/mobile")
  @Public()
  @ApiOperation({ summary: "App: start Google sign-in in the phone's browser (redirects to Google)" })
  async start(
    @Query({ schema: GoogleMobileStartQuery }) q: { challenge: string },
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (!googleSignInEnabled(this.env))
      throw new AppException("NOT_FOUND", 404, "Google sign-in is not set up");
    const finish = this.mobile.finishUrl(q.challenge);
    const r = await this.auth.api.signInSocial({
      body: { provider: "google", callbackURL: finish, errorCallbackURL: finish, disableRedirect: true },
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
    const body = (await r.json()) as { url?: string };
    if (!r.ok || !body.url)
      throw new AppException("SERVICE_UNAVAILABLE", 503, "Google sign-in could not start");
    // The state cookie must reach the browser so Google's return is accepted.
    const cookies = r.headers.getSetCookie();
    if (cookies.length) res.setHeader("set-cookie", cookies);
    res.setHeader("cache-control", "no-store");
    res.redirect(302, body.url);
  }

  /** Google's return lands here (via Better Auth): hand the app a one-time code, never the session itself. */
  @Get("google/mobile/finish")
  @Public()
  @ApiOperation({ summary: "App: finish Google sign-in and return to the app with a one-time code" })
  async finish(
    @Query({ schema: GoogleMobileFinishQuery }) q: { challenge: string; error?: string },
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader("cache-control", "no-store");
    const back = (params: Record<string, string>) =>
      res.redirect(302, `${MOBILE_RETURN_URL}?${new URLSearchParams(params).toString()}`);
    const ctx = await this.auth.$context;
    const name = ctx.authCookies.sessionToken.name;
    const raw = cookieValue(req.headers.cookie, name);
    const session = raw
      ? await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) }).catch(() => null)
      : null;
    if (q.error || !raw || !session) return back({ error: q.error ? "google" : "no-session" });
    const code = await this.mobile.issue(raw, q.challenge);
    // The browser itself stays signed out of our domain: the session now belongs to the app.
    res.setHeader(
      "set-cookie",
      `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${name.startsWith("__Secure-") ? "; Secure" : ""}`,
    );
    back({ code });
  }

  @Post("google/mobile/exchange")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "App: exchange the one-time code and its verifier for a session token (once)" })
  @ApiResponse({ status: 200, standardSchema: GoogleMobileToken })
  async exchange(
    @Body({ schema: GoogleMobileExchange }) body: GoogleMobileExchange,
  ): Promise<GoogleMobileToken> {
    const token = await this.mobile.redeem(body.code, body.verifier);
    if (!token)
      throw new AppException("UNAUTHENTICATED", 401, "This sign-in link has expired. Please try again.");
    return { token };
  }
}

function cookieValue(header: string | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(v) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}
