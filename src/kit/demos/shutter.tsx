/**
 * Kit demo for the roller shutter: the whole opening scene (HeroShutterScene)
 * in a pinned entry, so scrolling runs the full hero timeline: approach,
 * unlock, roll-up, push toward the opening. The lamps strike on load, as they
 * do after the homepage's logo sting.
 */
import { useEffect } from 'react';
import type { Demo } from '../KitApp';
import type { CameraName } from '../../three/core';
import { HeroShutterScene, HERO_CAMERA } from '../../three/scenes/HeroShutterScene';
import { startIntro } from '../../three/scenes/intro';

function ShutterHeroDemo() {
  useEffect(() => startIntro(), []);
  return <HeroShutterScene />;
}

export const shutterDemos: Demo[] = [
  {
    id: 'shutter',
    name: 'Roller shutter (opening scene)',
    // HeroObjectScene takes a preset object too; the scene drives the camera itself
    camera: HERO_CAMERA as unknown as CameraName,
    background: 'night',
    floor: 0,
    shadow: false,
    note: 'Lamps strike on load. Scroll: the camera approaches, the padlock pops and the hasp drops (a line of light under the rail), the shutter rolls up into its hood and warm light spills over the wet apron; the camera then moves toward the opening and the carton on its conveyor shows through the haze.',
    scene: <ShutterHeroDemo />,
  },
];
