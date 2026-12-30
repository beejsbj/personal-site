---
title: "Speedbreaker"
summary: "An Android app that gives you a breath before opening the apps you choose. You can continue, leave, or take a detour."
year: 2026
dateLabel: "Sep–Oct 2026"
role: "Product, design & development"
location: "Personal project"
tools:
  - "Kotlin"
  - "Jetpack Compose"
  - "Android AccessibilityService"
  - "Room"
  - "GitHub Actions"
featured: false
status: "selected"
cover: "/images/speedbreaker/hero.png"
links:
  - label: "Source"
    url: "https://github.com/beejsbj/speedbreaker"
  - label: "Download for Android"
    url: "https://github.com/beejsbj/speedbreaker/releases/latest"
media:
  - type: "image"
    src: "/images/speedbreaker/hero.png"
    alt: "Speedbreaker. A moment to breathe. Room to choose."
    width: 1600
    height: 720
  - type: "image"
    src: "/images/speedbreaker/overlay-01-breath.png"
    alt: "A ring prompts you to breathe in before Instagram opens."
    width: 1236
    height: 2745
  - type: "image"
    src: "/images/speedbreaker/overlay-03-choices-ready.png"
    alt: "After the breath you can continue, leave, or open Kindle, Notes, Duolingo or Maps."
    width: 1236
    height: 2745
  - type: "image"
    src: "/images/speedbreaker/settings-01-home-on.png"
    alt: "Home shows 18 minutes breathed, the choices made afterwards and three apps with check-in schedules."
    width: 1236
    height: 2745
order: 1
tags:
  - "android"
  - "digital wellbeing"
  - "open source"
hidden: false
---

## What did I open this for?

Opening Instagram to answer a message and opening it out of habit look identical to a phone. A tap is a tap.

I built Speedbreaker to put the decision back in that gap. A ring grows and shrinks through one breath. The breath lasts twelve seconds by default, adjustable from eight seconds to a minute. After the first eight seconds you can leave, pause Speedbreaker or take a detour to a book in Kindle. You pick the shortcuts. Continue unlocks when the full breath ends.

## When the pause has to give way

The tricky part was deciding when to get out of the way. Android’s accessibility service tells Speedbreaker when a selected app comes into view. For the first eight seconds, Home, Back and Recents can’t dismiss the breathing screen. A detected call or the emergency dialler needs to take priority immediately. On Samsung phones, setup also walks through the battery settings that can put the service to sleep.

## What counts

Home puts the time spent breathing first. It also counts what happens afterwards, including how often you choose to continue. That’s a perfectly good outcome.

The settings and resettable totals stay on the phone. There’s no account, analytics or cloud sync. The GitHub edition can contact GitHub to check for updates, with automatic checks off by default.
