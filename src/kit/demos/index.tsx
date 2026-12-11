import type { Demo } from '../KitApp';
import { cartonDemos } from './carton';
import { machineDemos } from './machines';
import { dataDemos } from './data';
import { shutterDemos } from './shutter';
import { journeyDemos } from './journey';
import { warehouseDemos } from './warehouse';
import { modelDemos } from './models';
import { inventoryDemos } from './inventory';

export const DEMOS: Demo[] = [...shutterDemos, ...warehouseDemos, ...journeyDemos, ...modelDemos, ...inventoryDemos, ...cartonDemos, ...machineDemos, ...dataDemos];
