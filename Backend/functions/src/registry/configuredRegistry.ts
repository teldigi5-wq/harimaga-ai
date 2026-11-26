import {ServiceDefinition} from "./serviceTypes";
import {createServiceRegistry} from "./serviceRegistry";
import {passportServiceDefinition} from "./passportConfig";
import {birthCertificateServiceDefinition} from "./birthCertificateConfig";
import {vehicleLicenceServiceDefinition} from "./vehicleLicenceConfig";

const serviceDefinitions: readonly ServiceDefinition[] = [
  passportServiceDefinition,
  birthCertificateServiceDefinition,
  vehicleLicenceServiceDefinition,
];

export const configuredServiceRegistry =
  createServiceRegistry(serviceDefinitions);
