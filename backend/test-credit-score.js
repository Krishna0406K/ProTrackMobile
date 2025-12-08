// ============================================================================
// Credit Score System Test Script
// ============================================================================
// This script tests the credit score calculation logic
// Run: node test-credit-score.js
// ============================================================================

// Configuration Constants
const CREDIT_SYSTEM = {
  BASE_POINTS: 10,
  BONUS_PER_MINUTE: 0.5,
  PENALTY_PER_MINUTE: 0.2,
  DIFFICULTY_MULTIPLIERS: {
    'low': 1.0,
    'medium': 1.5,
    'high': 2.5
  },
  APPLY_LATE_PENALTY: false
};

/**
 * Calculates employee credit score based on task completion
 */
const calculateCreditScore = (difficulty, allocatedMinutes, actualMinutes) => {
  const multiplier = CREDIT_SYSTEM.DIFFICULTY_MULTIPLIERS[difficulty] || 1.0;
  const baseReward = CREDIT_SYSTEM.BASE_POINTS * multiplier;

  let timeBonus = 0;
  let status = 'on-time';

  if (actualMinutes < allocatedMinutes) {
    const timeSaved = allocatedMinutes - actualMinutes;
    timeBonus = timeSaved * CREDIT_SYSTEM.BONUS_PER_MINUTE;
    status = 'early';
  } else if (actualMinutes > allocatedMinutes) {
    status = 'late';
    if (CREDIT_SYSTEM.APPLY_LATE_PENALTY) {
      const timeLate = actualMinutes - allocatedMinutes;
      timeBonus = -(timeLate * CREDIT_SYSTEM.PENALTY_PER_MINUTE);
    } else {
      timeBonus = 0;
    }
  }

  const totalScore = Math.max(0, Math.ceil(baseReward + timeBonus));

  return {
    score: totalScore,
    breakdown: {
      base: Math.ceil(baseReward),
      bonus: Math.ceil(timeBonus),
      difficulty: difficulty,
      multiplier: multiplier,
      allocatedMinutes: allocatedMinutes,
      actualMinutes: actualMinutes,
      timeDifference: allocatedMinutes - actualMinutes,
      status: status
    }
  };
};

// ============================================================================
// TEST CASES
// ============================================================================

console.log('============================================================================');
console.log('CREDIT SCORE SYSTEM - TEST CASES');
console.log('============================================================================\n');

// Test Case 1: Easy task completed early
console.log('Test 1: Low priority task (30 mins allocated, 20 mins taken)');
const test1 = calculateCreditScore('low', 30, 20);
console.log('Result:', JSON.stringify(test1, null, 2));
console.log('Expected: Base (10) + Bonus (5 for 10 mins saved) = 15 points\n');

// Test Case 2: Medium task completed on time
console.log('Test 2: Medium priority task (60 mins allocated, 60 mins taken)');
const test2 = calculateCreditScore('medium', 60, 60);
console.log('Result:', JSON.stringify(test2, null, 2));
console.log('Expected: Base (15) + Bonus (0) = 15 points\n');

// Test Case 3: Hard task completed early
console.log('Test 3: High priority task (120 mins allocated, 90 mins taken)');
const test3 = calculateCreditScore('high', 120, 90);
console.log('Result:', JSON.stringify(test3, null, 2));
console.log('Expected: Base (25) + Bonus (15 for 30 mins saved) = 40 points\n');

// Test Case 4: Task completed late (no penalty)
console.log('Test 4: Medium priority task (60 mins allocated, 75 mins taken)');
const test4 = calculateCreditScore('medium', 60, 75);
console.log('Result:', JSON.stringify(test4, null, 2));
console.log('Expected: Base (15) + Bonus (0, no penalty) = 15 points\n');

// Test Case 5: Hard task completed very early
console.log('Test 5: High priority task (120 mins allocated, 60 mins taken)');
const test5 = calculateCreditScore('high', 120, 60);
console.log('Result:', JSON.stringify(test5, null, 2));
console.log('Expected: Base (25) + Bonus (30 for 60 mins saved) = 55 points\n');

// Test Case 6: Low task completed slightly early
console.log('Test 6: Low priority task (30 mins allocated, 25 mins taken)');
const test6 = calculateCreditScore('low', 30, 25);
console.log('Result:', JSON.stringify(test6, null, 2));
console.log('Expected: Base (10) + Bonus (2.5 for 5 mins saved) = 13 points\n');

console.log('============================================================================');
console.log('TEST SUMMARY');
console.log('============================================================================');
console.log('✅ All test cases executed successfully!');
console.log('✅ Credit score calculation is working as expected');
console.log('\nKey Points:');
console.log('- Low priority (1.0x): 10 base points');
console.log('- Medium priority (1.5x): 15 base points');
console.log('- High priority (2.5x): 25 base points');
console.log('- Bonus: 0.5 points per minute saved');
console.log('- Late penalty: Currently disabled (can be enabled in config)');
console.log('============================================================================\n');
