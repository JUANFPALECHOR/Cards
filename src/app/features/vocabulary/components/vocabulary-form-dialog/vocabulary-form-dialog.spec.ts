import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppError } from '../../../../core/supabase/app-error';
import { VocabularyAiRepository, VocabularySuggestion } from '../../data/vocabulary-ai.repository';
import { VocabularyItem } from '../../models/vocabulary-item';
import { VocabularyFormDialog, VocabularySaveRequest } from './vocabulary-form-dialog';

const EXISTING: VocabularyItem = {
  id: '6704e229-8e15-40a3-9395-6046b31480f0',
  setId: 'set-1',
  term: 'Troubleshooting',
  translation: 'Diagnóstico y solución de problemas',
  example: null,
  notes: null,
  pronunciation: 'TRÁ-bol-shú-ting',
  status: 'new',
  learning: null,
  createdAt: '2026-10-30T00:00:00Z',
  updatedAt: '2026-10-30T00:00:00Z',
};

const SUGGESTION: VocabularySuggestion = {
  translation: 'par / extremo',
  pronunciation: 'PÍ-er',
  example: 'The VPN tunnel is down because the remote peer is unreachable.',
  note: 'El otro extremo de una conexión.',
  warning: 'También puede significar «compañero».',
};

describe('VocabularyFormDialog', () => {
  let fixture: ComponentFixture<VocabularyFormDialog>;
  let saved: VocabularySaveRequest[];
  const complete = vi.fn();

  beforeEach(() => {
    complete.mockReset().mockResolvedValue(SUGGESTION);
    TestBed.configureTestingModule({
      providers: [{ provide: VocabularyAiRepository, useValue: { complete } }],
    });
  });

  function aiButton(element: HTMLElement): HTMLButtonElement {
    return element.querySelector<HTMLButtonElement>('.ai-button')!;
  }

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function render(item: VocabularyItem | null): HTMLElement {
    fixture = TestBed.createComponent(VocabularyFormDialog);
    saved = [];
    fixture.componentInstance.save.subscribe((request) => saved.push(request));
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function field(element: HTMLElement, label: string): HTMLInputElement {
    const container = Array.from(element.querySelectorAll('app-form-field')).find((node) =>
      node.querySelector('label')?.textContent?.includes(label),
    );
    return container!.querySelector('input, textarea') as HTMLInputElement;
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function submit(element: HTMLElement): void {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('prioriza palabra y traducción y conserva los campos opcionales en Más detalles', () => {
    const element = render(null);
    const labels = Array.from(element.querySelectorAll('app-form-field label')).map((label) =>
      label.textContent?.replace('*', '').trim(),
    );
    expect(labels).toEqual([
      'Palabra o expresión en inglés',
      'Traducción al español',
      'Pronunciación aproximada (opcional)',
      'Oración de ejemplo',
      'Notas personales',
    ]);
    expect(field(element, 'Pronunciación').placeholder).toContain('TRÁ-bol-shú-ting');
    expect(element.querySelector('details')?.open).toBe(false);
  });

  it('guarda una palabra sin pronunciación como null', () => {
    const element = render(null);
    type(field(element, 'Palabra'), 'Device');
    type(field(element, 'Traducción'), 'Dispositivo');

    submit(element);

    expect(saved[0].input.pronunciation).toBeNull();
  });

  it('guarda la pronunciación escrita, recortando espacios sobrantes', () => {
    const element = render(null);
    type(field(element, 'Palabra'), 'Device');
    type(field(element, 'Pronunciación'), '  di-VÁIS   ');
    type(field(element, 'Traducción'), 'Dispositivo');

    submit(element);

    expect(saved[0].input).toEqual(
      expect.objectContaining({ term: 'Device', pronunciation: 'di-VÁIS' }),
    );
  });

  it('al editar carga la pronunciación existente y permite cambiarla', () => {
    const element = render(EXISTING);
    const input = field(element, 'Pronunciación');
    expect(element.querySelector('details')?.open).toBe(true);
    expect(input.value).toBe('TRÁ-bol-shú-ting');

    type(input, 'TRÁ-bol-shu-ting');
    submit(element);

    expect(saved[0].input.pronunciation).toBe('TRÁ-bol-shu-ting');
  });

  it('limita la longitud de la pronunciación', () => {
    const element = render(null);
    type(field(element, 'Palabra'), 'Device');
    type(field(element, 'Traducción'), 'Dispositivo');
    type(field(element, 'Pronunciación'), 'a'.repeat(101));

    submit(element);

    expect(saved).toHaveLength(0);
    expect(element.textContent).toContain('Máximo 100 caracteres.');
    expect(element.querySelector('details')?.open).toBe(true);
  });

  it('IA: no pide nada al escribir; con un clic rellena los campos sin guardar', async () => {
    const element = render(null);
    fixture.componentRef.setInput('setId', 'set-1');
    expect(aiButton(element).disabled).toBe(true);
    type(field(element, 'Palabra'), '  Peer ');
    fixture.detectChanges();
    expect(complete).not.toHaveBeenCalled();
    expect(aiButton(element).disabled).toBe(false);

    aiButton(element).click();
    await settle();

    expect(complete).toHaveBeenCalledExactlyOnceWith('Peer', 'set-1');
    expect(field(element, 'Traducción').value).toBe('par / extremo');
    expect(field(element, 'Pronunciación').value).toBe('PÍ-er');
    expect(field(element, 'ejemplo').value).toBe(SUGGESTION.example);
    expect(field(element, 'Notas').value).toBe(SUGGESTION.note);
    expect(element.querySelector('details')?.open).toBe(true);
    expect(element.textContent).toContain('También puede significar');
    expect(element.querySelector('.ai-undo')).toBeNull();
    expect(saved).toHaveLength(0);

    submit(element);
    expect(saved[0].input.translation).toBe('par / extremo');
  });

  it('IA: mientras carga se deshabilita y los clics repetidos no duplican la solicitud', async () => {
    let resolve!: (value: VocabularySuggestion) => void;
    complete.mockReturnValue(new Promise<VocabularySuggestion>((done) => (resolve = done)));
    const element = render(null);
    type(field(element, 'Palabra'), 'Peer');
    fixture.detectChanges();

    aiButton(element).click();
    aiButton(element).click();
    fixture.detectChanges();
    aiButton(element).click();

    expect(complete).toHaveBeenCalledOnce();
    expect(aiButton(element).disabled).toBe(true);
    expect(aiButton(element).textContent).toContain('Completando');
    resolve(SUGGESTION);
    await settle();
    expect(aiButton(element).disabled).toBe(false);
  });

  it('IA: un error se explica, conserva lo escrito y permite volver a pedir', async () => {
    complete.mockRejectedValueOnce(new AppError('ai-unknown-term'));
    const element = render(null);
    type(field(element, 'Palabra'), 'Peeer');
    type(field(element, 'Traducción'), 'mi texto');
    fixture.detectChanges();

    aiButton(element).click();
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('no reconoce');
    expect(field(element, 'Traducción').value).toBe('mi texto');

    type(field(element, 'Palabra'), 'Peer');
    fixture.detectChanges();
    aiButton(element).click();
    await settle();
    expect(complete).toHaveBeenCalledTimes(2);
    expect(field(element, 'Traducción').value).toBe('par / extremo');
  });

  it('IA: permite deshacer cuando reemplaza campos ya escritos', async () => {
    const element = render(EXISTING);
    aiButton(element).click();
    await settle();
    expect(field(element, 'Traducción').value).toBe('par / extremo');

    element.querySelector<HTMLButtonElement>('.ai-undo')!.click();
    fixture.detectChanges();

    expect(field(element, 'Traducción').value).toBe(EXISTING.translation);
    expect(field(element, 'Pronunciación').value).toBe('TRÁ-bol-shú-ting');
    expect(saved).toHaveLength(0);
  });

  it('IA: descarta la respuesta si la palabra cambió mientras se completaba', async () => {
    let resolve!: (value: VocabularySuggestion) => void;
    complete.mockReturnValue(new Promise<VocabularySuggestion>((done) => (resolve = done)));
    const element = render(null);
    type(field(element, 'Palabra'), 'Peer');
    fixture.detectChanges();
    aiButton(element).click();
    type(field(element, 'Palabra'), 'Routing');
    fixture.detectChanges();

    resolve(SUGGESTION);
    await settle();

    expect(field(element, 'Traducción').value).toBe('');
    expect(element.textContent).toContain('Cambiaste la palabra');
  });
});
