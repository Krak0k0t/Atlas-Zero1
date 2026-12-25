import {
  ASTROLABE_RING_LABELS,
} from '../scene/ObservatoryExpeditionArea';
import { createFullscreenButton } from './fullscreenControl';

export interface AstrolabeModalState {
  rings: [number, number, number];
  solved: boolean;
  foundTablet: boolean;
  foundChart: boolean;
  foundLog: boolean;
}

export interface AstrolabeModalCallbacks {
  onChangeRing: (ringIndex: 0 | 1 | 2, nextValue: number) => void;
  onTryEngage: () => { solved: boolean; matchedCount: number };
  onClose: () => void;
}

/**
 * Interactive 3-Ring Mechanical Astrolabe Puzzle Modal (Task 7 Section 6).
 * Fixed logical solution deduced from the Observatory's Coordinate Tablet, Star Chart,
 * and Observation Log — impossible to win by random mashing, with live SVG + 3D brass ring motion.
 */
export class AstrolabeModal {
  public readonly el: HTMLDivElement;
  private readonly callbacks: AstrolabeModalCallbacks;
  private readonly dialOuter: SVGGElement;
  private readonly dialMid: SVGGElement;
  private readonly dialInner: SVGGElement;
  private readonly ringReadouts: [HTMLElement, HTMLElement, HTMLElement];
  private readonly cluesBox: HTMLElement;
  private readonly feedbackEl: HTMLElement;
  private readonly engageBtn: HTMLButtonElement;

  private state: AstrolabeModalState = {
    rings: [0, 1, 4],
    solved: false,
    foundTablet: false,
    foundChart: false,
    foundLog: false,
  };
  private visible = false;
  private solveCloseTimer: number | null = null;

  constructor(callbacks: AstrolabeModalCallbacks) {
    this.callbacks = callbacks;

    this.el = document.createElement('div');
    this.el.className = 'az-modal-backdrop az-astrolabe-backdrop';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-label', 'Механическая астролябия Старой Обсерватории');

    this.el.innerHTML = `
      <div class="az-modal-card az-astrolabe-card">
        <div class="az-modal-header">
          <div>
            <div class="az-modal-kicker">Старая Обсерватория Кальдеры · Купольный механизм</div>
            <h2 class="az-modal-title">Механическая астролябия</h2>
          </div>
          <div class="az-modal-header-actions">
            <button type="button" class="az-icon-btn" data-astrolabe-close aria-label="Закрыть">✕</button>
          </div>
        </div>

        <div class="az-astrolabe-body">
          <div class="az-astrolabe-visual">
            <svg viewBox="0 0 280 280" class="az-astrolabe-svg" aria-hidden="true">
              <defs>
                <radialGradient id="astroCoreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="#8cf5df" stop-opacity="0.85" />
                  <stop offset="100%" stop-color="#1b2630" stop-opacity="0" />
                </radialGradient>
              </defs>
              <circle cx="140" cy="140" r="128" fill="#101820" stroke="#475b6b" stroke-width="2" />
              <circle cx="140" cy="140" r="30" fill="url(#astroCoreGlow)" />
              <!-- 6 engraved 60-degree brass bezel calibration ticks -->
              <g stroke="rgba(216,178,100,0.45)" stroke-width="1.4">
                <line x1="140" y1="14" x2="140" y2="266" />
                <line x1="31" y1="77" x2="249" y2="203" />
                <line x1="249" y1="77" x2="31" y2="203" />
              </g>
              <!-- Fixed top sighting index triangle -->
              <polygon points="140,6 133,20 147,20" fill="#f0c869" />

              <!-- Outer Ring (Horizon / Azimuth) -->
              <g data-dial-outer transform="rotate(0 140 140)">
                <circle cx="140" cy="140" r="112" fill="none" stroke="#c89e4c" stroke-width="11" stroke-dasharray="16 6" />
                <circle cx="140" cy="28" r="6" fill="#ffe18c" />
                <line x1="140" y1="22" x2="140" y2="38" stroke="#18222c" stroke-width="2" />
              </g>

              <!-- Middle Ring (Constellation) -->
              <g data-dial-mid transform="rotate(0 140 140)">
                <circle cx="140" cy="140" r="82" fill="none" stroke="#5bb8a6" stroke-width="10" stroke-dasharray="12 7" />
                <circle cx="140" cy="58" r="5.5" fill="#9cf5df" />
              </g>

              <!-- Inner Ring (Zero Meridian Shift) -->
              <g data-dial-inner transform="rotate(0 140 140)">
                <circle cx="140" cy="140" r="52" fill="none" stroke="#dfb96d" stroke-width="9" />
                <polygon points="140,84 135,98 145,98" fill="#ffe39a" />
              </g>

              <circle cx="140" cy="140" r="14" fill="#d4ab5a" stroke="#18222c" stroke-width="3" />
            </svg>
            <div class="az-astrolabe-clues" data-astrolabe-clues></div>
          </div>

          <div class="az-astrolabe-controls">
            <p class="az-astrolabe-intro">
              Восстановите положение трёх латунных колец, сверив их с подсказками во дворе и Зале звёздных карт, затем замкните защёлку привода.
            </p>

            <div class="az-astrolabe-ring-row">
              <div>
                <div class="az-ring-title">I · Внешнее кольцо — Горизонт (Азимут)</div>
                <div class="az-ring-value" data-ring-val="0">0° · С</div>
              </div>
              <div class="az-ring-btns">
                <button type="button" class="az-btn az-btn-small" data-ring-step="0:-1">◄</button>
                <button type="button" class="az-btn az-btn-small" data-ring-step="0:1">►</button>
              </div>
            </div>

            <div class="az-astrolabe-ring-row">
              <div>
                <div class="az-ring-title">II · Среднее кольцо — Дуга склонения</div>
                <div class="az-ring-value" data-ring-val="1">II · Фонарь</div>
              </div>
              <div class="az-ring-btns">
                <button type="button" class="az-btn az-btn-small" data-ring-step="1:-1">◄</button>
                <button type="button" class="az-btn az-btn-small" data-ring-step="1:1">►</button>
              </div>
            </div>

            <div class="az-astrolabe-ring-row">
              <div>
                <div class="az-ring-title">III · Внутреннее кольцо — Сдвиг меридиана</div>
                <div class="az-ring-value" data-ring-val="2">-04°00′</div>
              </div>
              <div class="az-ring-btns">
                <button type="button" class="az-btn az-btn-small" data-ring-step="2:-1">◄</button>
                <button type="button" class="az-btn az-btn-small" data-ring-step="2:1">►</button>
              </div>
            </div>

            <div class="az-astrolabe-feedback" data-astrolabe-feedback>
              Кольца сбиты с рабочей риски. Настройте все три шкалы и проверьте зацепление.
            </div>

            <div class="az-astrolabe-actions">
              <button type="button" class="az-btn az-btn-primary" data-astrolabe-engage>
                Зафиксировать кольца и проверить привод
              </button>
              <button type="button" class="az-btn" data-astrolabe-close-btn>
                Отойти от прибора
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    // Mount Fullscreen button in modal header (keeping all-windows Fullscreen coverage!)
    const headerActions = this.el.querySelector('.az-modal-header-actions');
    if (headerActions) {
      headerActions.prepend(createFullscreenButton('modal'));
    }

    this.dialOuter = this.el.querySelector('[data-dial-outer]') as SVGGElement;
    this.dialMid = this.el.querySelector('[data-dial-mid]') as SVGGElement;
    this.dialInner = this.el.querySelector('[data-dial-inner]') as SVGGElement;
    this.ringReadouts = [
      this.el.querySelector('[data-ring-val="0"]') as HTMLElement,
      this.el.querySelector('[data-ring-val="1"]') as HTMLElement,
      this.el.querySelector('[data-ring-val="2"]') as HTMLElement,
    ];
    this.cluesBox = this.el.querySelector('[data-astrolabe-clues]') as HTMLElement;
    this.feedbackEl = this.el.querySelector('[data-astrolabe-feedback]') as HTMLElement;
    this.engageBtn = this.el.querySelector('[data-astrolabe-engage]') as HTMLButtonElement;

    this.el.querySelector('[data-astrolabe-close]')?.addEventListener('click', () => this.callbacks.onClose());
    this.el.querySelector('[data-astrolabe-close-btn]')?.addEventListener('click', () => this.callbacks.onClose());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.callbacks.onClose();
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-ring-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.state.solved) return;
        const [idxStr, deltaStr] = (btn.dataset.ringStep ?? '0:1').split(':');
        const idx = Number(idxStr) as 0 | 1 | 2;
        const delta = Number(deltaStr);
        const nextVal = (((this.state.rings[idx] + delta) % 6) + 6) % 6;
        this.state.rings[idx] = nextVal;
        this.callbacks.onChangeRing(idx, nextVal);
        this.renderState();
      });
    });

    this.engageBtn.addEventListener('click', () => {
      if (this.state.solved) return;
      const res = this.callbacks.onTryEngage();
      if (res.solved) {
        this.state.solved = true;
        this.feedbackEl.className = 'az-astrolabe-feedback is-solved';
        this.feedbackEl.textContent =
          'Резонанс достигнут! Все три кольца встали в паз — створки купола раскрываются, телескоп выходит на линию Илиара.';
        this.renderState();
        this.solveCloseTimer = window.setTimeout(() => {
          this.solveCloseTimer = null;
          if (this.visible) this.callbacks.onClose();
        }, 1450);
      } else {
        this.feedbackEl.className = 'az-astrolabe-feedback is-error';
        if (res.matchedCount === 0) {
          this.feedbackEl.textContent =
            'Скрежет шестерён: ни одно кольцо не вошло в рабочий паз (0 из 3). Сверьте табличку во дворе, звёздную карту и журнал.';
        } else if (res.matchedCount === 1) {
          this.feedbackEl.textContent =
            'Глухой щелчок зацепа: верно выставлено колец — 1 из 3. Продолжайте сверку по записям Обсерватории.';
        } else {
          this.feedbackEl.textContent =
            'Почти в резонансе! Верно выставлено колец — 2 из 3. Осталось поправить последнюю шкалу.';
        }
      }
    });
  }

  public show(nextState: AstrolabeModalState): void {
    this.state = { ...nextState, rings: [...nextState.rings] as [number, number, number] };
    this.visible = true;
    this.el.classList.add('is-visible');
    if (this.state.solved) {
      this.feedbackEl.className = 'az-astrolabe-feedback is-solved';
      this.feedbackEl.textContent =
        'Астролябия зафиксирована в рабочем положении: 120° · ЮВ / IV · Корона / +07°00′. Купол открыт.';
    } else {
      this.feedbackEl.className = 'az-astrolabe-feedback';
      this.feedbackEl.textContent =
        'Кольца сбиты с рабочей риски. Настройте все три шкалы и нажмите «Зафиксировать кольца».';
    }
    this.renderState();
  }

  public hide(): void {
    this.visible = false;
    this.el.classList.remove('is-visible');
    if (this.solveCloseTimer !== null) {
      window.clearTimeout(this.solveCloseTimer);
      this.solveCloseTimer = null;
    }
  }

  public isVisible(): boolean {
    return this.visible;
  }

  private renderState(): void {
    const [r0, r1, r2] = this.state.rings;
    this.dialOuter.setAttribute('transform', `rotate(${r0 * 60} 140 140)`);
    this.dialMid.setAttribute('transform', `rotate(${r1 * 60} 140 140)`);
    this.dialInner.setAttribute('transform', `rotate(${r2 * 60} 140 140)`);

    this.ringReadouts[0].textContent = ASTROLABE_RING_LABELS[0][r0] ?? '';
    this.ringReadouts[1].textContent = ASTROLABE_RING_LABELS[1][r1] ?? '';
    this.ringReadouts[2].textContent = ASTROLABE_RING_LABELS[2][r2] ?? '';

    const disabled = this.state.solved;
    this.engageBtn.disabled = disabled;
    this.engageBtn.textContent = disabled
      ? 'Механизм зафиксирован · Купол открыт'
      : 'Зафиксировать кольца и проверить привод';
    this.el.querySelectorAll<HTMLButtonElement>('[data-ring-step]').forEach((b) => {
      b.disabled = disabled;
    });

    const lines = [
      this.state.foundTablet
        ? '✓ Табличка во дворе: Внешнее кольцо — 120° · ЮВ'
        : '○ Осмотрите каменную табличку во дворе Обсерватории',
      this.state.foundChart
        ? '✓ Звёздная карта: Среднее кольцо — IV · Корона'
        : '○ Изучите звёздную карту в Зале звёздных карт',
      this.state.foundLog
        ? '✓ Журнал наблюдений: Внутреннее кольцо — +07°00′'
        : '○ Прочтите старый журнал наблюдений на пюпитре',
    ];
    this.cluesBox.innerHTML = lines.map((l) => `<div class="az-clue-line">${l}</div>`).join('');
  }
}
