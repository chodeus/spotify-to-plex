---
title: Home
layout: home
nav_order: 1
---

<div class="home-top">
  <img src="assets/images/logo.png" width="104" alt="">
  <h1>Playlists to Plex</h1>
  <p>Your Spotify, ListenBrainz and Apple Music playlists, kept in step in <a href="https://plex.tv/">Plex</a>.</p>
  <a class="home-button home-button-first" href="installation">Install</a>
  <a class="home-button" href="quick-start">Quick start</a>
</div>

<img class="home-picture" src="assets/images/app_overview.jpg" alt="The Playlists page of the app, with playlists from Spotify, ListenBrainz and Apple Music">

<div class="home-cards">
  <div>
    <h2>Three sources</h2>
    <p>Any Spotify playlist, Spotify's own mixes included, plus albums and liked songs. <a href="synchronization#sources">ListenBrainz and Apple Music</a> by link, with no account.</p>
  </div>
  <div>
    <h2>Matching you can tune</h2>
    <p><a href="matching#standard-or-strict">Standard</a> fills your playlists. Strict also compares length and version, so a remix does not take the place of the original.</p>
  </div>
  <div>
    <h2>Missing songs</h2>
    <p>Sent to <a href="integrations/lidarr">Lidarr</a> or <a href="integrations/slskd">slskd</a>, or listed as <a href="integrations/tidal">Tidal</a> links.</p>
  </div>
  <div>
    <h2>Syncs by itself</h2>
    <p>Each playlist <a href="synchronization">at its own interval</a>, for <a href="spotify/users#plex-home-user">Plex Home users</a> too. <a href="integrations/discord">Discord</a> tells you when something did not sync.</p>
  </div>
</div>

## Get going

1. [Install](installation) the container with Docker, Portainer or Unraid.
2. [Set up Spotify](spotify/). Skip this if you only use ListenBrainz and Apple Music.
3. Paste a playlist link, open the playlist, and click **Create in Plex**. The [Quick start](quick-start) shows each step.
