import { unminifyClass, findClassModule, ClassModule } from '@decky/ui';

function findCommunityClasses(): ClassModule | void {
  return findClassModule((m) => m.CommunityContentContainer !== undefined);
}

function debugUnminifyClasses(
  hashes: string[],
  communityClasses: ClassModule
): Record<string, { originalName: string | void; steamClass: string | void }> {
  const result: Record<string, { originalName: string | void; steamClass: string | void }> = {};

  for (const hash of hashes) {
    const originalName = unminifyClass(hash);
    const steamClass = originalName ? communityClasses[originalName] : undefined;
    result[hash] = { originalName, steamClass };
  }

  console.log('[Class Utils] Debug mapping:', result);
  return result;
}

const HASHED_CLASSES = [
  '_1aP1bu_l_kDbKMN7XDNmzg',
  '_1dJuvQ4rvlB0q8vmLJH3l2',
  '_1dUfyyQCMEoIAcsyLVxzpA',
  '_1gbP5LTrY5-iovVIjgi-kd',
  '_1GfHtX6GRZ_5BukahmkQp4',
  '_1I55h8ejmOddwvE4LFbSEq',
  '_1KWg1lNi4uh754axvyQIbJ',
  '_1NRN70rIb7x4BuBjP2fz69',
  '_1Q2q_tQ9_Eq8YdEHNAHS3F',
  '_1SQ30LQnUhED7sXI79rmas',
  '_1TNqq9Li-8cwVCdCD2IYiB',
  '_1ul9ZRBfhF0vyj-hrit6nU',
  '_1vyaNMXlzD5PnlbVusQwia',
  '_17iCvVAxnC3dSA3LKShx_t',
  '_23Pup1qLf91kwjALd-jFGc',
  '_28zG981gOe1Sn9M3DvUdw6',
  '_290KSp85s48oovzIXHpZ1k',
  '_2BQAi2pkqVG2CiorzGb9Ck',
  '_2co0ek5jbAvxuML8CcgsBy',
  '_2EOPVRm0FFn4LjXaGZ0Xh9',
  '_2G5B7o_YoI__u11--EFjal',
  '_2lNdDLgjQdeBXmMlPO8lvq',
  '_2oSH-6bFKAalu8s6i3BIO_',
  '_2r4TK4BAuU-J4FuF_O7v_5',
  '_2xEgUh8bB82nVRtIzS6EHD',
  '_31ptFGGMZrSQc5BCX1e5lm',
  '_33Cd4gWWUSqwn-dCRv_9Ko',
  '_3A_c3YHYd4YIjA8Y-olnPl',
  '_3AoQ6Gu9jJ6BCK8TiMic30',
  '_3BEgJ9I-_0mVQ1f0a_KF4I',
  '_3FIjYetykQsFYR08l1v7Ls',
  '_3h-QRJGxnVOIExtHD1R0f2',
  '_3i0kopAostOz2IDi9HqmeN',
  '_3jY6xWI4URhFyYsanh9VKL',
  '_3lh8aaHNMcFvupuNhQDfFt',
  '_3Q3kETm6PND6WIiN-yjbj',
  '_3QS6OBHpvI5bXsSQA2zQuW',
  '_3uabislt81gdMksbxzc-iN',
  '_3Uy7tGY-DstlA3jV6dGEfB',
  '_3xUpb5DWXPFNcHHIcv-9pe',
  '_3XZzfVx8SPRZc4kLownPRd',
  '_-85o5-M_cGo-fefOuWwER',
  '_9U5OLeUwMgJpZ9LIWRZVb',
  'A6G1leLXs7Vqw45hoXg-l',
  'AxZMHRu3YIxDFr0a-MP6n',
  'CwZqp0ZwInfY8H9jUO4Xy',
  'CXcKDaVWKpnWoc0odvoHl',
  'dKX6Y9sc3T0eOFFMsbxFO',
  'jjN9CtYfeIJoHpKOCmKOx',
  'l0pbvMApUzYaf32F51pIO',
  'Mj5HqvDXedpotuga04XmY',
  'nibodjvvrm86uCfnnAn4g',
  'NlL1tQGqhUyRhv6p9zwTZ',
  'rMbCqh2ydczoq62EticF5',
  'UhvgnRdPkZbRLaSD8iqLd',
  'vzLedtsu3TtTlKLEKzIhH',
  'xsBpzsjWWv0lqaQr0yzrG'
];

function d() {
  const communityClasses = findCommunityClasses();
  if (!communityClasses) {
    console.log('[Class Utils] Community classes module not found');
    return {};
  }
  return debugUnminifyClasses(HASHED_CLASSES, communityClasses);
}

export { findCommunityClasses, debugUnminifyClasses, d };
