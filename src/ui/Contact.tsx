import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ADDRESS_LINE, CONTACT_INFO, MAP_LINK, SERVICE_OPTIONS } from '../content';

export const telHref = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`;

/*
 * Enquiry form. Set VITE_WEB3FORMS_KEY at build time to a Web3Forms access key
 * to deliver enquiries by email through Web3Forms. Otherwise set
 * VITE_ENQUIRY_ENDPOINT to a URL that accepts a JSON POST (a form service, CRM
 * webhook or your own API). With neither, the form validates and tells the
 * visitor plainly that nothing was sent.
 */
const WEB3FORMS_KEY = (import.meta.env.VITE_WEB3FORMS_KEY as string | undefined) || '';
const ENDPOINT = (import.meta.env.VITE_ENQUIRY_ENDPOINT as string | undefined) || '';
const CONNECTED = !!(WEB3FORMS_KEY || ENDPOINT);

type Field = 'name' | 'company' | 'email' | 'phone' | 'service' | 'volume' | 'message';
type Values = Record<Field, string>;

const EMPTY: Values = { name: '', company: '', email: '', phone: '', service: '', volume: '', message: '' };

function validate(v: Values) {
  const e: Partial<Record<Field, string>> = {};
  if (v.name.trim().length < 2) e.name = 'Please enter your name.';
  if (v.company.trim().length < 2) e.company = 'Please enter your company name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) e.email = 'Please enter a valid email address.';
  const digits = v.phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) e.phone = 'Please enter a phone number with 10 to 15 digits.';
  if (!v.service) e.service = 'Please choose a service.';
  if (v.volume.trim().length < 2) e.volume = 'Please give an approximate monthly volume.';
  return e;
}

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'offline' } | { kind: 'error'; msg: string };

export function Contact() {
  const [v, setV] = useState<Values>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [copied, setCopied] = useState<boolean | 'failed'>(false);
  // Honeypot: hidden from people, so only bots fill it in.
  const [botcheck, setBotcheck] = useState(false);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const errors = validate(v);
  const show = (f: Field) => (touched[f] ? errors[f] : undefined);

  const set = (f: Field) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [f]: e.target.value }));
  const blur = (f: Field) => () => setTouched((p) => ({ ...p, [f]: true }));

  // Move focus to the confirmation when the form is replaced by it.
  useEffect(() => {
    if (status.kind === 'sent') doneRef.current?.focus();
  }, [status.kind]);

  // Warn before leaving with a partly filled, unsent enquiry.
  const dirty = status.kind !== 'sent' && (Object.keys(v) as Field[]).some((f) => v[f].trim() !== '');
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const summary = () =>
    [
      `Name: ${v.name}`,
      `Company: ${v.company}`,
      `Email: ${v.email}`,
      `Phone: ${v.phone}`,
      `Service: ${v.service}`,
      `Monthly requirement: ${v.volume}`,
      `Message: ${v.message || '-'}`,
    ].join('\n');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched({ name: true, company: true, email: true, phone: true, service: true, volume: true });
    if (Object.keys(errors).length) {
      const first = (['name', 'company', 'email', 'phone', 'service', 'volume'] as Field[]).find((f) => errors[f]);
      if (first) document.getElementById(`f-${first}`)?.focus();
      return;
    }
    if (!CONNECTED) {
      setStatus({ kind: 'offline' });
      return;
    }
    if (botcheck) {
      // A bot filled the hidden field: send nothing.
      setStatus({ kind: 'sent' });
      setV(EMPTY);
      setTouched({});
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      if (WEB3FORMS_KEY) {
        const res = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            access_key: WEB3FORMS_KEY,
            subject: `New enquiry from prempan.com: ${v.service}`,
            from_name: 'PREMPAN website',
            replyto: v.email.trim(),
            ...v,
            source: 'prempan.com homepage',
            page: location.pathname,
            botcheck: '',
          }),
        });
        let data: { success?: boolean; message?: string } | null = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }
        if (data?.success !== true) {
          throw new Error(data?.message ? `${data.message}.`.replace(/\.\.$/, '.') : `The server answered ${res.status}.`);
        }
      } else {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ ...v, source: 'prempan.com homepage' }),
        });
        if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      }
      setStatus({ kind: 'sent' });
      setV(EMPTY);
      setTouched({});
    } catch (err) {
      setStatus({ kind: 'error', msg: err instanceof Error ? err.message : 'The request failed.' });
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary());
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied('failed');
    }
  }

  const input = (f: Field, label: string, type = 'text', extra: Record<string, string | boolean> = {}) => (
    <label className={`fld${show(f) ? ' bad' : ''}`} htmlFor={`f-${f}`}>
      <span id={`l-${f}`}>{label}</span>
      {/* Named by the label text alone; the error is its description, not part of its name. */}
      <input
        id={`f-${f}`}
        name={f}
        type={type}
        value={v[f]}
        onChange={set(f)}
        onBlur={blur(f)}
        aria-labelledby={`l-${f}`}
        aria-invalid={!!show(f)}
        required
        aria-describedby={show(f) ? `e-${f}` : undefined}
        {...extra}
      />
      {show(f) && (
        <em id={`e-${f}`} className="err">
          {show(f)}
        </em>
      )}
    </label>
  );

  return (
    <section id="contact" className="contact" aria-labelledby="contact-title">
      <div className="contact-in">
        <div className="contact-lead">
          <h2 id="contact-title">Tell us what you need to move.</h2>
          <p>
            Tell us what you store, what you ship and where it needs to go. We’ll come back with a plan for space,
            handling and transport sized to your volumes.
          </p>
          <dl className="reach">
            <div>
              <dt>Call</dt>
              <dd>
                {CONTACT_INFO.phones.map((n) => (
                  <a key={n} href={telHref(n)}>
                    {n}
                  </a>
                ))}
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${CONTACT_INFO.email}`}>{CONTACT_INFO.email}</a>
              </dd>
            </div>
            <div>
              <dt>WhatsApp</dt>
              <dd>
                <a href={CONTACT_INFO.whatsapp} target="_blank" rel="noopener">
                  Message us on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </dd>
            </div>
            <div>
              <dt>Office and warehouse</dt>
              <dd>
                <address>{ADDRESS_LINE}</address>
                <a href={MAP_LINK} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </dd>
            </div>
          </dl>
        </div>
        {status.kind === 'sent' ? (
          <div className="form-done" role="status">
            <h3 ref={doneRef} tabIndex={-1}>
              Thank you. Your enquiry has been sent.
            </h3>
            <p>Our team will contact you using the details you shared.</p>
            <button className="btn line" type="button" onClick={() => setStatus({ kind: 'idle' })}>
              Send another enquiry
            </button>
          </div>
        ) : (
          <form className="form" onSubmit={submit} noValidate aria-labelledby="contact-title">
            <div className="row">
              {input('name', 'Name', 'text', { autoComplete: 'name' })}
              {input('company', 'Company', 'text', { autoComplete: 'organization' })}
            </div>
            <div className="row">
              {input('email', 'Email', 'email', { autoComplete: 'email', inputMode: 'email', spellCheck: false })}
              {input('phone', 'Phone', 'tel', { autoComplete: 'tel', inputMode: 'tel' })}
            </div>
            <div className="row">
              <label className={`fld${show('service') ? ' bad' : ''}`} htmlFor="f-service">
                <span id="l-service">Service required</span>
                <select
                  id="f-service"
                  name="service"
                  value={v.service}
                  onChange={set('service')}
                  onBlur={blur('service')}
                  aria-labelledby="l-service"
                  aria-invalid={!!show('service')}
                  required
                  aria-describedby={show('service') ? 'e-service' : undefined}
                >
                  <option value="">Choose a service</option>
                  {SERVICE_OPTIONS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                {show('service') && (
                  <em id="e-service" className="err">
                    {show('service')}
                  </em>
                )}
              </label>
              {input('volume', 'Approximate monthly volume', 'text', {
                placeholder: 'e.g. 3,000\u00a0sq\u00a0ft or 8,000\u00a0orders a month…',
                autoComplete: 'off',
              })}
            </div>
            <input
              type="checkbox"
              name="botcheck"
              checked={botcheck}
              onChange={(e) => setBotcheck(e.target.checked)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              style={{ display: 'none' }}
            />
            <label className="fld" htmlFor="f-message">
              <span>
                Message <small>(optional)</small>
              </span>
              <textarea
                id="f-message"
                name="message"
                rows={4}
                autoComplete="off"
                value={v.message}
                onChange={set('message')}
              />
            </label>
            <button className="btn solid big" type="submit" disabled={status.kind === 'sending'}>
              {status.kind === 'sending' ? 'Sending…' : 'Discuss your logistics requirements'}
            </button>
            {WEB3FORMS_KEY && (
              <p className="form-pending">
                Enquiries are delivered by email through Web3Forms.
              </p>
            )}
            {!CONNECTED && status.kind === 'idle' && (
              <p className="form-pending">
                This form is not connected to an inbox yet. Until it is, please call or email the PREMPAN team using the
                details alongside.
              </p>
            )}
            {status.kind === 'offline' && (
              <div className="form-note" role="status">
                <p>
                  <strong>Not sent.</strong> This preview is not connected to an inbox yet, so your enquiry was not delivered.
                  You can copy the details and send them to the PREMPAN team directly.
                </p>
                <button type="button" className="btn line" onClick={copy}>
                  {copied === true ? 'Copied' : 'Copy my details'}
                </button>
                {copied === 'failed' && (
                  <>
                    <p>Couldn’t copy. Select the text below and copy it.</p>
                    <pre className="form-copy" style={{ whiteSpace: 'pre-wrap', userSelect: 'all', font: 'inherit', margin: 0 }}>
                      {summary()}
                    </pre>
                  </>
                )}
              </div>
            )}
            {status.kind === 'error' && (
              <div className="form-note" role="alert">
                <p>
                  <strong>Not sent.</strong> {status.msg} Please try again in a moment.
                </p>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
