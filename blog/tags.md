---
layout: default
title: Tags
description: Posts grouped by tag.
permalink: /blog/tags/
---

# Tags

[← All posts](/blog/)

---

{% assign tags = site.tags | sort %}
{% for entry in tags %}
<h2 id="{{ entry[0] | slugify }}">{{ entry[0] }}</h2>
<ul>
{% for post in entry[1] %}
  <li>
    <a href="{{ post.url | relative_url }}">{{ post.title }}</a>
    <span style="color: #888; font-size: 0.85em;"> — {{ post.date | date: "%B %-d, %Y" }}</span>
  </li>
{% endfor %}
</ul>
{% endfor %}
