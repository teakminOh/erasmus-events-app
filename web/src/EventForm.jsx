import React, { useState } from 'react';

// <input type="datetime-local"> works in local time without a zone; the API uses ISO instants.
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Rule 5: title, start and end (end after start), place, category and a price ≥ 0; an optional https ticket link. */
export function validate(values, creating, noun = 'event') {
  const errors = {};
  if (!values.title) errors.title = 'Enter a title.';
  if (!values.startsAt) errors.startsAt = `Enter when the ${noun} starts.`;
  else if (creating && new Date(values.startsAt) <= new Date()) errors.startsAt = 'The start must be in the future.';
  if (!values.endsAt) errors.endsAt = `Enter when the ${noun} ends.`;
  else if (values.startsAt && new Date(values.endsAt) <= new Date(values.startsAt)) errors.endsAt = 'The end must be after the start.';
  if (!values.placeName) errors.placeName = 'Enter the place.';
  if (!values.categoryId) errors.categoryId = 'Choose a category.';
  if (values.price === '' || Number.isNaN(Number(values.price))) errors.price = 'Enter a price (0 for free).';
  else if (Number(values.price) < 0) errors.price = 'The price can’t be negative.';
  if (values.ticketLink && !/^https:\/\/\S+$/.test(values.ticketLink)) errors.ticketLink = 'The ticket link must start with https://.';
  if (values.chatLink && !/^https:\/\/(chat\.whatsapp\.com|t\.me)\/\S+$/.test(values.chatLink)) {
    errors.chatLink = 'Paste a WhatsApp (https://chat.whatsapp.com/…) or Telegram (https://t.me/…) invite link.';
  }
  if (values.capacity &&!/^([1-9]|[1-4]\d|50)$/.test(values.capacity)) errors.capacity = 'Enter a number of places from 1 to 50, or leave it empty.';
  return errors;
}

function Field({ name, label, error, hint, children }) {
  const describedBy = [hint && name + '-hint', error && name + '-error'].filter(Boolean).join(' ') || undefined;
  return <div className="field">
    <label htmlFor={name}>{label}</label>
    {React.cloneElement(children, { id: name, name, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': describedBy })}
    {hint && <p id={name + '-hint'} className="hint">{hint}</p>}
    {error && <p id={name + '-error'} className="field-error">{error}</p>}
  </div>;
}

/**
 * Create or edit an event (F3, #25) or a student's plan (F20). The API checks the same rules; its message is shown
 * if it still refuses.
 */
export default function EventForm({ event, template, plan = false, categories, busy, error, onSubmit, onCancel }) {
  const creating = !event;
  // A quick plan (F25) only fills in the new form; the student can still change everything.
  const initial = event ?? template ?? null;
  const noun = plan ? 'plan' : 'event';
  const [errors, setErrors] = useState({});

  function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = Object.fromEntries(['title', 'description', 'startsAt', 'endsAt', 'placeName', 'placeAddress',
      'categoryId', 'price', 'ticketLink', 'capacity', 'chatLink'].map(key => [key, String(f.get(key) ?? '').trim()]));
    if (plan) {
      // A plan has no price or tickets: those fields are hidden, and an edit keeps what the plan already has.
      values.price = String(event?.price ?? 0);
      values.ticketLink = event?.ticketLink ?? '';
    }
    const found = validate(values, creating, noun);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      // Move to the first field to fix, so keyboard and screen-reader users land on it.
      e.currentTarget.elements.namedItem(Object.keys(found)[0])?.focus();
      return;
    }
    const data = {
      title: values.title,
      description: values.description,
      categoryId: values.categoryId,
      price: Number(values.price),
      ticketLink: values.ticketLink || null
    };
    // When editing, send time and place only if they changed. The inputs keep whole minutes, so resending an
    // unchanged time with seconds would look like a change and email every subscriber (#41, #45).
    if (creating || values.startsAt !== toLocalInput(event.startsAt)) data.startsAt = new Date(values.startsAt).toISOString();
    if (creating || values.endsAt !== toLocalInput(event.endsAt)) data.endsAt = new Date(values.endsAt).toISOString();
    if (creating || values.placeName !== event.place.name || values.placeAddress !== (event.place.address ?? '')) {
      data.place = { name: values.placeName, address: values.placeAddress };
    }
    // Places (F21): empty means no limit, which the API takes as 0.
    if (creating || values.capacity !== String(event.capacity ?? '')) {
      data.capacity = values.capacity ? Number(values.capacity) : 0;
    }
    // Group chat (F22): an empty link removes it.
    if (creating ? values.chatLink : values.chatLink !== (event.chatLink ?? '')) {
      data.chatLink = values.chatLink;
    }
    onSubmit(data);
  }

  return <main className="login form-wide"><section>
    <h1>{creating ? 'New ' + noun : 'Edit ' + noun}</h1>
    <form onSubmit={submit} noValidate>
      <Field name="title" label="Title" error={errors.title}>
        <input maxLength={120} defaultValue={initial?.title} />
      </Field>
      <Field name="description" label="Description (optional)">
        <textarea rows={4} maxLength={2000} defaultValue={event?.description} />
      </Field>
      <div className="pair">
        <Field name="startsAt" label="Starts" error={errors.startsAt}>
          <input type="datetime-local" defaultValue={toLocalInput(initial?.startsAt)} />
        </Field>
        <Field name="endsAt" label="Ends" error={errors.endsAt}>
          <input type="datetime-local" defaultValue={toLocalInput(initial?.endsAt)} />
        </Field>
      </div>
      <div className="pair">
        <Field name="placeName" label="Place" error={errors.placeName}>
          <input maxLength={120} defaultValue={event?.place.name} />
        </Field>
        <Field name="placeAddress" label="Address (optional)">
          <input maxLength={200} defaultValue={event?.place.address} />
        </Field>
      </div>
      {/* The select is re-created when the categories arrive, so the default (an edited event or a quick plan) is
          applied even if the form opened before they loaded. */}
      <Field name="categoryId" label="Category" error={errors.categoryId}>
        <select key={categories.length} defaultValue={initial?.category?.id ?? ''}>
          <option value="">Choose a category</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </Field>
      <Field name="capacity" label="Places (optional)" error={errors.capacity}
        hint={(plan ? 'How many people can join you' : 'How many people can join')
          + ', from 1 to 50. Leave empty for no limit. When it’s full, others can join a waitlist.'}>
        <input type="number" inputMode="numeric" min="1" max="50" step="1" defaultValue={initial?.capacity ?? ''} />
      </Field>
      <Field name="chatLink" label="Group chat link (optional)" error={errors.chatLink}
        hint="A WhatsApp or Telegram invite. Only people going see it, so you can arrange the details together.">
        <input type="url" maxLength={300} placeholder="https://chat.whatsapp.com/…" defaultValue={event?.chatLink ?? ''} />
      </Field>
      {!plan && <>
        <Field name="price" label="Price in euros" error={errors.price} hint="0 means free.">
          <input type="number" inputMode="decimal" min="0" step="0.01" defaultValue={event?.price ?? '0'} />
        </Field>
        <Field name="ticketLink" label="Ticket link (optional)" error={errors.ticketLink}>
          <input type="url" maxLength={500} placeholder="https://" defaultValue={event?.ticketLink ?? ''} />
        </Field>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{busy ? 'Saving…' : creating ? (plan ? 'Post plan' : 'Publish event') : 'Save changes'}</button>
        <button type="button" className="text-button" onClick={onCancel}>Back</button>
      </div>
    </form>
  </section></main>;
}
