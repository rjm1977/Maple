"""Compatibility CLI for the Atlas exporter."""
from export_atlas import export_atlas
if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser();p.add_argument("database");p.add_argument("output");a=p.parse_args();export_atlas(a.database,a.output)
