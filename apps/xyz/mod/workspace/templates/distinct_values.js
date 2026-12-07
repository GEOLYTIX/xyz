export default `
  SELECT distinct(\${field})
  FROM \${table}
  WHERE true \${filter} \${viewport}
  ORDER BY \${field};`;
