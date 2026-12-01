import pyarrow as pa
import pyarrow.parquet as pq
from pathlib import Path

source = Path("../data/raw/beijing_2025")
destination = Path("../data/processed/beijing_2025")

destination.mkdir(parents=True, exist_ok=True)

files = [
    "orders_2025-01_public.parquet",
    "orders_2025-07_public.parquet",
    "stations_public.parquet"
]

for name in files:
    table = pq.read_table(source / name)

    new_fields = [
        pa.field(
            field.name,
            pa.timestamp("us")
            if pa.types.is_timestamp(field.type)
            and field.type.unit == "ns"
            else field.type,
            nullable=field.nullable,
            metadata=field.metadata
        )
        for field in table.schema
    ]

    new_schema = pa.schema(new_fields, metadata=table.schema.metadata)
    converted = table.cast(new_schema)

    pq.write_table(converted, destination / name)
    print(f"Converted: {name}")

print("All files converted successfully!")