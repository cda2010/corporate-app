import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Payment2ApiClient } from '../api/payment2-api.client';
import { OfferContextService } from '../offer/offer-context.service';
import { OrgTreeService } from '../org/org-tree.service';
import type { CorpDirRole } from '../org/org-tree.model';
import { keycloak } from './keycloak';

export type CorpRole = CorpDirRole;

export interface CorpUser {
  username: string;
  displayName: string;
  company: string;
  role: CorpRole;
  directoryUserId?: string;
}

/** Ordre de priorité quand le token porte plusieurs rôles portail. */
const ROLE_PRIORITY: CorpRole[] = ['GROUP_ADMIN', 'TREASURER', 'CHECKER', 'ACCOUNTANT', 'MAKER', 'ADMIN', 'VIEWER'];

/** Session Keycloak (OIDC code + PKCE), rattachée à l'annuaire Identity après connexion. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly userSignal = signal<CorpUser | null>(null);

  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => !!this.userSignal());

  constructor() {
    keycloak.onAuthLogout = () => this.userSignal.set(null);
    keycloak.onTokenExpired = () => {
      keycloak.updateToken(30).catch(() => this.userSignal.set(null));
    };
    if (keycloak.authenticated) {
      this.userSignal.set(this.fromToken());
      void this.bindDirectory();
    }
  }

  /** Redirige vers la page de connexion Keycloak. */
  login(redirectPath = '/app/dashboard'): Promise<void> {
    return keycloak.login({ redirectUri: `${location.origin}${redirectPath}` });
  }

  logout(): void {
    this.userSignal.set(null);
    try {
      this.injector.get(OfferContextService).clear();
    } catch {
      /* ignore */
    }
    void keycloak.logout({ redirectUri: `${location.origin}/login` });
  }

  token(): string | null {
    return keycloak.token ?? null;
  }

  /** Token rafraîchi s'il expire dans moins de 30 s ; null si pas de session. */
  async validToken(): Promise<string | null> {
    if (!keycloak.authenticated) return null;
    try {
      await keycloak.updateToken(30);
      return keycloak.token ?? null;
    } catch {
      this.userSignal.set(null);
      return null;
    }
  }

  canApprove(): boolean {
    const jwtRole = this.userSignal()?.role;
    if (isApproverRole(jwtRole)) return true;
    // Fallback : rôle annuaire Identity (périmètre session / impersonation)
    try {
      const dirRole = this.injector.get(OrgTreeService).activeUser()?.role;
      return isApproverRole(dirRole);
    } catch {
      return false;
    }
  }

  private fromToken(): CorpUser {
    const t = (keycloak.tokenParsed ?? {}) as Record<string, unknown>;
    const roles = Array.isArray(t['roles']) ? (t['roles'] as string[]) : [];
    const username = String(t['preferred_username'] ?? t['sub'] ?? '');
    return {
      username,
      displayName: String(t['name'] ?? username),
      company: 'ABC Holding',
      role: ROLE_PRIORITY.find((r) => roles.includes(r)) ?? 'VIEWER'
    };
  }

  /** Rattache la session à l'utilisateur de l'annuaire Identity (non bloquant). */
  private async bindDirectory(): Promise<void> {
    try {
      const org = this.injector.get(OrgTreeService);
      const offer = this.injector.get(OfferContextService);
      const api = this.injector.get(Payment2ApiClient);
      await org.hydrateFromApi();
      const username = this.userSignal()?.username ?? '';
      // Prefer exact Identity username match (by-username), then local map
      if (username) {
        const remote = await firstValueFrom(api.getIdentityUserByUsername(username));
        if (remote?.id) {
          const local = org.users().find((u) => u.id === remote.id);
          if (local) org.setActiveUser(local.id);
        }
      }
      const directory = org.bindSessionUser(username);
      const current = this.userSignal();
      if (directory && current) {
        this.userSignal.set({
          ...current,
          displayName: directory.name || current.displayName,
          directoryUserId: directory.id,
          // Aligne le rôle portail sur l’annuaire si JWT n’a que VIEWER
          role:
            current.role === 'VIEWER' && directory.role
              ? (directory.role as CorpRole)
              : current.role
        });
        await offer.loadForUser(directory.id);
      } else {
        await offer.loadForUser(null);
      }
    } catch {
      /* org locale / démo */
    }
  }
}

function isApproverRole(role: string | undefined | null): boolean {
  return (
    role === 'GROUP_ADMIN' ||
    role === 'TREASURER' ||
    role === 'CHECKER' ||
    role === 'ADMIN'
  );
}
