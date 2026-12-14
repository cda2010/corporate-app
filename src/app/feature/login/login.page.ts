import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'corp-login',
  standalone: true,
  imports: [],
  template: `
    <div class="login">
      <section class="hero">
        <svg class="pattern" width="420" height="420" viewBox="0 0 420 420" aria-hidden="true">
          <defs>
            <pattern id="wbg" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M20 2 L38 20 L20 38 L2 20 Z"
                fill="none"
                stroke="#FFDD00"
                stroke-opacity="0.30"
                stroke-width="1.6"
              />
              <circle cx="20" cy="20" r="2.6" fill="#FFFFFF" fill-opacity="0.18" />
            </pattern>
            <radialGradient id="wbgf" cx="76%" cy="16%" r="74%">
              <stop offset="0%" stop-color="#fff" stop-opacity="1" />
              <stop offset="100%" stop-color="#fff" stop-opacity="0" />
            </radialGradient>
            <mask id="wbgm"><rect width="420" height="420" fill="url(#wbgf)" /></mask>
          </defs>
          <rect width="420" height="420" fill="url(#wbg)" mask="url(#wbgm)" />
        </svg>

        <div class="logo" aria-label="Coris Money">
          <img src="/logo.png" alt="Coris Money" width="44" height="44" />
          <span class="logo-name">Coris <em>Money</em></span>
        </div>

        <div class="hero-copy">
          <h1>Votre banque,<br /><em>où que vous soyez.</em></h1>
          <p>
            Virements, factures, trésorerie et achats : le portail entreprise Coris sur grand
            écran, connecté à payment-2.
          </p>
          <ul>
            @for (p of points; track p.label) {
              <li>
                <span class="ico"><i [class]="p.icon"></i></span>
                <span>{{ p.label }}</span>
              </li>
            }
          </ul>
        </div>
        <footer>Établissement agréé UEMOA · fonds cantonnés en banque</footer>
      </section>

      <section class="form-side">
        <div class="form-wrap">
          <div class="eyebrow">Espace entreprise</div>
          <h2>Connexion</h2>
          <p class="lead">Vous allez être redirigé vers la page d’authentification sécurisée Coris.</p>

          @if (error()) {
            <div class="corp-alert err">{{ error() }}</div>
          }

          <button type="button" class="corp-btn primary cta" [disabled]="busy()" (click)="submit()">
            <i class="pi pi-sign-in"></i>
            {{ busy() ? 'Redirection…' : 'Se connecter' }}
          </button>

          <div class="secure">
            <i class="pi pi-verified"></i>
            <span
              >Identifiant, mot de passe et mot de passe oublié sont gérés par le serveur
              d’authentification (Keycloak).</span
            >
          </div>
          <p class="hint">
            Comptes démo : <code>jean</code> / <code>Jean&#64;1234</code> (administrateur),
            <code>paul</code> / <code>Paul&#64;1234</code> (trésorier),
            <code>marie</code> / <code>Marie&#64;1234</code> (comptable).
          </p>
        </div>
      </section>
    </div>
  `,
  styles: `
    .login {
      min-height: 100vh;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
      color: var(--cm-ink);
    }
    .hero {
      padding: 56px 56px 48px;
      color: #fff;
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      background: #0079b8;
      background-image:
        radial-gradient(88% 78% at 84% -14%, rgba(150, 219, 252, 0.3) 0%, rgba(126, 206, 246, 0) 66%),
        linear-gradient(156deg, #0079b8 0%, #005c88 48%, #00456a 100%);
    }
    .pattern {
      position: absolute;
      top: -40px;
      right: -60px;
      pointer-events: none;
    }
    .logo {
      position: relative;
      align-self: flex-start;
      height: 56px;
      display: inline-flex;
      align-items: center;
      gap: 12px;
      background: transparent;
      color: #fff;
      padding: 0;
    }
    .logo img {
      width: 48px;
      height: 48px;
      border-radius: 0;
      object-fit: contain;
      display: block;
      background: transparent;
    }
    .logo-name {
      font-size: 1.35rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #fff;
    }
    .logo-name em {
      font-style: normal;
      color: #ffdd00;
    }
    .hero-copy {
      position: relative;
      margin-top: auto;
      max-width: 460px;
    }
    .hero-copy h1 {
      margin: 0;
      font-size: 42px;
      font-weight: 800;
      letter-spacing: -0.035em;
      line-height: 1.05;
    }
    .hero-copy em {
      font-style: normal;
      color: var(--cm-yellow);
    }
    .hero-copy > p {
      margin: 16px 0 0;
      font-size: 16px;
      font-weight: 500;
      line-height: 1.55;
      color: #dceef8;
    }
    ul {
      list-style: none;
      margin: 28px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    li {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;
      font-weight: 600;
      color: #dceef8;
    }
    .ico {
      width: 34px;
      height: 34px;
      border-radius: 11px;
      background: rgba(255, 255, 255, 0.16);
      display: grid;
      place-items: center;
      flex: none;
      color: var(--cm-yellow);
    }
    footer {
      position: relative;
      margin-top: 40px;
      font-size: 12px;
      font-weight: 600;
      color: #a9d5ec;
    }
    .form-side {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 48px 40px;
      background: #fff;
    }
    .form-wrap {
      width: 100%;
      max-width: 400px;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--cm-cyan-dark);
    }
    h2 {
      margin: 8px 0 0;
      font-size: 30px;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .lead {
      margin: 6px 0 22px;
      font-size: 14px;
      font-weight: 500;
      color: var(--cm-muted);
      line-height: 1.5;
    }
    .corp-alert {
      margin-bottom: 4px;
    }
    .cta {
      width: 100%;
      height: 54px;
      margin-top: 20px;
      border-radius: 14px;
      font-size: 16px;
    }
    .secure {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      margin-top: 18px;
      padding: 12px 13px;
      border-radius: 14px;
      background: var(--cm-canvas);
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1.45;
      color: var(--cm-body);
    }
    .secure i {
      color: var(--cm-cyan-dark);
      margin-top: 1px;
    }
    .hint {
      margin: 14px 0 0;
      font-size: 12px;
      color: var(--cm-muted);
    }
    @media (max-width: 840px) {
      .hero {
        display: none;
      }
    }
  `
})
export class LoginPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly points = [
    { icon: 'pi pi-bolt', label: 'Virements RTGS / SWIFT en quelques clics' },
    { icon: 'pi pi-building', label: 'Scopes SUBTREE / DIRECT par utilisateur' },
    { icon: 'pi pi-shield', label: 'Compte agréé, fonds cantonnés en banque' }
  ];

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl('/app/dashboard');
    }
  }

  async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.login('/app/dashboard');
    } catch {
      this.busy.set(false);
      this.error.set('Serveur d’authentification injoignable');
    }
  }
}
