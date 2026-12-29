---
version: alpha
name: 띄움
description: 검은 밤바다. 빛은 달, 배, 기록에만 있다.
colors:
  primary: "#e9edf4"
  on-primary: "#0a0c10"
  background: "#07080a"
  panel: "#12151a"
  soft: "#a3abb8"
  harm: "#ff8a7d"
typography:
  title:
    fontFamily: Pretendard Variable
    fontSize: 72px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.02em
  date:
    fontFamily: Pretendard Variable
    fontSize: 44px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.02em
  body:
    fontFamily: Pretendard Variable
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.65
  small:
    fontFamily: Pretendard Variable
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
rounded:
  sm: 4px
  md: 6px
spacing:
  sm: 12px
  md: 24px
motion:
  cover:
    duration: 1200ms
    timingFunction: ease
components:
  button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    height: 44px
  sea:
    backgroundColor: "{colors.background}"
    textColor: "{colors.soft}"
  dialog:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
  harm-note:
    backgroundColor: "{colors.background}"
    textColor: "{colors.harm}"
---

## Overview

바다가 화면을 다 씁니다. 글자와 버튼은 바다를 가리지 않는 자리에만 놓습니다.

## Colors

- 흰빛은 지나간 배와 열린 날입니다.
- 붉은색은 민간인 피해가 보고된 날에만 씁니다. 버튼이나 장식에는 쓰지 않습니다.

## Layout

글은 왼쪽 아래에서 시작합니다. 293일 기록은 화면 아래에 열려, 수평선과 그날의 바다가 위에 그대로 보입니다.

## Do's and Don'ts

- 기록 그래프의 세로축은 실제 비율대로 둡니다. 닫힌 날이 작게 보이는 것이 이 자료의 내용입니다.
- 피해 표시를 보여 줄 때는 기록이 끊긴 기간이 있다는 설명을 함께 둡니다.
