# Market Analysis – Student Event App

This document summarises research into existing event and community platforms, looking at the features, business models and limitations that matter for a student-focused event app.

## Competitors Analysed

| App | Platforms | Pricing | Main Limitation |
|-----|-----------|---------|-----------------|
| Meetup | Web / Mobile | Paid subscription (€12/month or €112/year), 7-day free trial | Paid to create groups |
| Fizz | iOS only | – | Not available on Android or web |
| CORQ | Mobile only | – | Campus and university must be enrolled in the app |
| Eventbrite | – | – | Could not log in, so it was not analysed |
| Luma | Web / Mobile | Free account | Not student-specific |

---

## Meetup

**Onboarding**
- On sign-up, asks the user to pick the categories they are interested in.
- Recommends groups straight after sign-up.

**Monetisation**
- Monthly subscription of **€12** or annual subscription of **€112**.
- **7-day** free trial.
- Creating a group requires payment.
- One of the subscription tiers gives access to the app's **API**.

**Features**
- Built-in chat.
- AI assistant that helps when creating a group.
- Unclear whether it has a friends feature.

---

## Fizz

- **Only works on iOS**, so Android and web users are left out.

---

## CORQ

- **Only works on mobile.**
- The user's campus has to be registered in the app.
- The user's university has to be enrolled in the app.
- These requirements make it hard to use at institutions that have not joined.

---

## Eventbrite

- Could not log in to the platform, so no features were analysed.

---

## Luma

**Accounts & Discovery**
- Accounts can be created for free.
- Users subscribe to **topics** that group related events.
- Each topic has a **map** showing where its events take place.
- Users can create their own **calendar**.

**Event Creation**
- When creating an event, the organiser can set:
  - Location
  - Time range
  - Ticket price
  - Capacity
  - Whether attendance needs approval
- Events can be **public** or **private**.
- Supports multiple **ticket types**.
- Connects to **Stripe** for payments.

**Communication**
- Organisers can invite people.
- Organisers can message everyone attending the event.

---

## Feature Comparison

| Feature | Meetup | Fizz | CORQ | Luma |
|---------|:------:|:----:|:----:|:----:|
| Free to use | ❌ (trial only) | – | – | ✅ |
| Cross-platform | ✅ | ❌ (iOS) | ❌ (mobile) | ✅ |
| Interest / topic selection | ✅ | – | – | ✅ |
| Group / event recommendations | ✅ | – | – | – |
| Chat / attendee messaging | ✅ | – | – | ✅ |
| AI-assisted creation | ✅ | – | – | – |
| Event map | – | – | – | ✅ |
| Personal calendar | – | – | – | ✅ |
| Ticketing & payments | – | – | – | ✅ (Stripe) |
| Public / private events | – | – | – | ✅ |
| Approval-based attendance | – | – | – | ✅ |
| Public API | ✅ (paid tier) | – | – | – |
| No institution enrollment needed | ✅ | – | ❌ | ✅ |

*"–" = not observed or not analysed.*

---

## Key Takeaways

- **Gap in the market:** none of the apps is both student-focused and easy to access. CORQ targets students but depends on universities enrolling, Fizz is iOS-only, and Meetup charges for key features.
- **Features worth adopting:**
  - Choosing interests on sign-up, followed by personalised recommendations (Meetup, Luma).
  - Topic-based discovery with a map of events (Luma).
  - Flexible event setup: capacity, approval, public/private, ticket types (Luma).
  - Messaging between organisers and attendees (Meetup, Luma).
  - A personal calendar of events (Luma).
- **Things to avoid:**
  - Being limited to one platform (Fizz, CORQ).
  - Requiring institutions to enroll before students can use the app (CORQ).
  - Charging for basic actions such as creating a group (Meetup).

---

## Opportunity for Differentiation

- **Student-only:** sign-up requires a school email.
- **No institution enrolment needed**, unlike CORQ.
- **Cross-platform** (web and mobile), unlike Fizz.
- **Free core features**, unlike Meetup.
- **Social discovery:** the feed is driven by what friends are attending.
- **AI-powered discovery:** none of the analysed competitors offers a conversational assistant for finding events or a "Surprise me" recommendation mode. Meetup's AI only helps with creating groups.
