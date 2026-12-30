import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import { LANGUAGES, MAX_LANGUAGES, countryName, languageName, sortedCountries } from './erasmus.js';
import { quickDates } from './filters.js';
import { VISIBLE_TO_OTHERS } from './People.jsx';
import PhotoField from './PhotoField.jsx';
import { MAX_ANSWER, MAX_PROMPTS, PROMPTS } from './prompts.js';
import YourData from './YourData.jsx';

/**
 * Arrival and departure dates and interests from the approved categories (#14), and the optional home country and
 * languages that people going to the same plan see (F23).
 */
export default function Mobility({ token, profile, onSaved, onCancel, onExpire, onDeleted }) {
  const [categories, setCategories] = useState([]);
  const [dateError, setDateError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const [promptError, setPromptError] = useState('');
  const firstTime = !profile.arrivalDate || !profile.departureDate;

  // Reads the latest onExpire without reloading the categories whenever the parent re-renders.
  const loadFailed = useEffectEvent(err => { if (err.status === 401) onExpire(); else setError(err.message); });
  useEffect(() => {
    let current = true;
    request('/categories', { token }).then(
      list => { if (current) setCategories(list.filter(category => category.approved)); },
      err => { if (current) loadFailed(err); });
    return () => { current = false; };
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const arrivalDate = fields.get('arrivalDate');
    const departureDate = fields.get('departureDate');
    setError('');
    setDateError('');
    // ISO dates compare correctly as strings; the API also checks this and the 12-month limit.
    if (departureDate <= arrivalDate) {
      setDateError('Your departure date must be after your arrival date.');
      return;
    }
    // The account goes 30 days after this date, so a wrong year would delete it. A stay that has just ended can still
    // be saved as it is.
    if (departureDate !== profile.departureDate && departureDate < quickDates().today.from) {
      setDateError('This departure date is in the past. Check the day and the year.');
      return;
    }
    const languages = fields.getAll('languages');
    if (languages.length > MAX_LANGUAGES) {
      setLanguageError(`Choose up to ${MAX_LANGUAGES} languages.`);
      return;
    }
    setLanguageError('');
    const answers = fields.getAll('answer').map(answer => answer.trim());
    const prompts = fields.getAll('prompt').map((prompt, i) => ({ prompt, answer: answers[i] })).filter(item => item.answer);
    if (prompts.some(item => !item.prompt) || new Set(prompts.map(item => item.prompt)).size < prompts.length) {
      setPromptError(prompts.some(item => !item.prompt) ? 'Choose what your answer is about.' : 'Choose two different ones.');
      return;
    }
    setPromptError('');
    setBusy(true);
    try {
      onSaved(await request('/me', { method: 'PATCH', token,
        data: { arrivalDate, departureDate, interests: fields.getAll('interests'),
          homeCountry: fields.get('homeCountry') ?? '', languages,
          personalisationEnabled: fields.has('personalisationEnabled'), discoverable: fields.has('discoverable'),
          instagram: fields.get('instagram'), whatsapp: fields.get('whatsapp'), prompts } }));
    } catch (err) {
      if (err.status === 401) onExpire();
      else if (err.code === 'INVALID_MOBILITY_DATES') setDateError(err.message);
      else setError(err.message);
    } finally { setBusy(false); }
  }

  const describedBy = dateError ? 'date-error' : undefined;
  const departureDescribedBy = dateError ? 'expiry-hint date-error' : 'expiry-hint';
  return <main className="login"><section>
    <h1>{firstTime ? 'When are you here?' : 'Your stay'}</h1>
    <p>Your dates and interests help us show events that fit your stay.</p>
    <form onSubmit={submit}>
      <label>Arrival date
        <input name="arrivalDate" type="date" required defaultValue={profile.arrivalDate ?? ''}
          aria-invalid={dateError ? 'true' : undefined} aria-describedby={describedBy} />
      </label>
      <label>Departure date
        <input name="departureDate" type="date" required defaultValue={profile.departureDate ?? ''}
          aria-invalid={dateError ? 'true' : undefined} aria-describedby={departureDescribedBy} />
      </label>
      <p id="expiry-hint" className="hint">Your account is deleted 30 days after this date. We email you at least a week
        before. Staying longer? Change the date here.</p>
      {dateError && <p id="date-error" role="alert">{dateError}</p>}
      <fieldset className="interests">
        <legend>Interests (optional)</legend>
        {categories.map(category => <label key={category.id} className="check">
          <input type="checkbox" name="interests" value={category.id}
            defaultChecked={profile.interests?.includes(category.id)} />{category.name}
        </label>)}
      </fieldset>
      {/* Business rule 15: off until the student turns it on; "For you" then also uses the events they joined. */}
      <label className="check">
        <input type="checkbox" name="personalisationEnabled" defaultChecked={profile.personalisationEnabled === true}
          aria-describedby="personalisation-hint" />Use the events I join to improve “For you”
      </label>
      <p id="personalisation-hint" className="hint">Off: “For you” uses only your interests, where your friends are going and popular events.</p>
      <label>Home country (optional)
        <select name="homeCountry" defaultValue={profile.homeCountry ?? ''} aria-describedby="erasmus-hint">
          <option value="">Prefer not to say</option>
          {sortedCountries().map(code => <option key={code} value={code}>{countryName(code)}</option>)}
        </select>
      </label>
      <fieldset className="interests" aria-describedby={languageError ? 'erasmus-hint language-error' : 'erasmus-hint'}>
        <legend>Languages you speak (optional)</legend>
        {LANGUAGES.map(code => <label key={code} className="check">
          <input type="checkbox" name="languages" value={code} defaultChecked={profile.languages?.includes(code)} />
          {languageName(code)}
        </label>)}
      </fieldset>
      <p id="erasmus-hint" className="hint">People going to the same plan as you see your home country.</p>
      <PhotoField token={token} profile={profile} onExpire={onExpire} />
      {/* F29: something to reply to, which is easier than starting from nothing. */}
      <fieldset className="prompts" aria-describedby={promptError ? 'prompts-hint prompts-error' : 'prompts-hint'}>
        <legend>Something to talk about (optional)</legend>
        <p id="prompts-hint" className="hint">Finish up to two sentences. People can reply to them when they say hi.</p>
        {Array.from({ length: MAX_PROMPTS }, (_, i) => <div key={i} className="pair">
          <select name="prompt" aria-label={`Sentence ${i + 1}`} defaultValue={profile.prompts?.[i]?.prompt ?? ''}>
            <option value="">Choose a sentence</option>
            {Object.entries(PROMPTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <input name="answer" aria-label={`Your answer ${i + 1}`} maxLength={MAX_ANSWER} placeholder="Your answer"
            autoComplete="off" defaultValue={profile.prompts?.[i]?.answer ?? ''} />
        </div>)}
        {promptError && <p id="prompts-error" role="alert">{promptError}</p>}
      </fieldset>
      {/* Rule 23: off until the student turns it on, and it works both ways. */}
      <label className="check">
        <input type="checkbox" name="discoverable" defaultChecked={profile.discoverable === true}
          aria-describedby="discoverable-hint" />Show me to students who arrived around the same time
      </label>
      <p id="discoverable-hint" className="hint">You see them too. {VISIBLE_TO_OTHERS}</p>
      {/* Rule 24: the API returns these only to friends. */}
      <div className="pair">
        <label>Instagram name (optional)
          <input name="instagram" maxLength={200} autoComplete="off" autoCapitalize="none" placeholder="ana.erasmus"
            defaultValue={profile.instagram ?? ''} aria-describedby="contact-hint" />
        </label>
        <label>WhatsApp number (optional)
          <input name="whatsapp" type="tel" maxLength={200} autoComplete="tel" placeholder="+351 912 345 678"
            defaultValue={profile.whatsapp ?? ''} aria-describedby="contact-hint" />
        </label>
      </div>
      <p id="contact-hint" className="hint">Only people you accept as friends see these. You can also write to each other in the app.
        WhatsApp shows them your phone number.</p>
      {languageError && <p id="language-error" role="alert">{languageError}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {onCancel && <button type="button" className="text-button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
    {!firstTime && onDeleted && <YourData token={token} onExpire={onExpire} onDeleted={onDeleted} />}
  </section></main>;
}
