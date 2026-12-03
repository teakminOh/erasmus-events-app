package pt.labdsof.events.coreapi.domain;

/** Someone going, as the other people going see them (F22, F23): first name and home country, if they gave one. */
public record Participant(String firstName, String homeCountry) {
}
