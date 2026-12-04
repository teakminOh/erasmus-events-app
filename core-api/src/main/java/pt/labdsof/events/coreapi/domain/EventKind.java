package pt.labdsof.events.coreapi.domain;

/**
 * Who an event comes from: an official event published by a verified organiser (F2), or a plan that any student
 * posts, such as a weekend trip or a hike that others can join (F20).
 */
public enum EventKind {
	OFFICIAL, PLAN
}
